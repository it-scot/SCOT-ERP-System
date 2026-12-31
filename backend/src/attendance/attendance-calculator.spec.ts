import {
  AttendanceStatus,
  HalfDayPeriod,
  LeaveStatus,
  LeaveType,
  ShortLeaveDuration,
} from '@prisma/client';
import {
  computeDailyAttendance,
  type DailyLeaveInfo,
} from './attendance-calculator';
import { RawBiometricPunch } from './biometric-db.service';

const defaultSchedules = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: '08:00',
  endTime: '17:00',
  isWorking: true,
}));

function punch(
  id: string,
  colomboIsoWithoutOffset: string,
  readerName: string | null = null,
): RawBiometricPunch {
  // Parse Asia/Colombo (+05:30) timestamp to UTC Date
  return {
    id,
    pin: '54',
    eventTime: new Date(`${colomboIsoWithoutOffset}+05:30`),
    readerName,
    readerState: null,
    deviceName: '192.168.50.25',
    verifyMode: 'fp',
    eventName: null,
  };
}

describe('computeDailyAttendance', () => {
  it('uses first event_time as First IN, last as Last OUT, logs intermediate punches, and strips device IPs', () => {
    const result = computeDailyAttendance({
      userId: 'u1',
      dateKey: '2026-12-22', // Tuesday
      rawPunches: [
        punch('1', '2026-12-22T08:15:00', '192.168.50.25-1-In'),
        punch('2', '2026-12-22T08:15:25', '192.168.50.25-1-In'), // double-tap within 60s -> ignored
        punch('3', '2026-12-22T12:30:00', '192.168.50.25-2-Out'),
        punch('4', '2026-12-22T13:15:00', '192.168.50.25-2-In'),
        punch('5', '2026-12-22T18:05:00', '192.168.50.25-1-Out'),
      ],
      schedules: defaultSchedules,
      isOnApprovedLeave: false,
      isHoliday: false,
      now: new Date('2026-12-22T19:00:00+05:30'),
    });

    expect(result).not.toBeNull();
    expect(result!.status).toBe(AttendanceStatus.LATE);
    expect(result!.lateMinutes).toBe(15);
    expect(result!.earlyLeaveMinutes).toBe(0);
    expect(result!.otHours).toBe(0.5); // 35 min past 17:30 grace -> 1 x 0.5h block
    expect(result!.punches).toHaveLength(4);
    expect(result!.intermediateCount).toBe(2);
    expect(result!.workedMinutes).toBe(590); // 08:15 -> 18:05 = 9h 50m = 590m
    expect(result!.breakMinutes).toBe(45);
    expect(result!.intermediateMinutes).toBe(45);
    expect(
      result!.punches.every(
        (p) => p.readerName === null && p.deviceName === null,
      ),
    ).toBe(true);
  });

  it('marks past working days with no punches as ABSENT unless on approved leave or holiday', () => {
    const absent = computeDailyAttendance({
      userId: 'u1',
      dateKey: '2026-12-21', // Monday
      rawPunches: [],
      schedules: defaultSchedules,
      isOnApprovedLeave: false,
      isHoliday: false,
      now: new Date('2026-12-22T10:00:00+05:30'),
    });
    expect(absent?.status).toBe(AttendanceStatus.ABSENT);

    const onLeave = computeDailyAttendance({
      userId: 'u1',
      dateKey: '2026-12-21',
      rawPunches: [],
      schedules: defaultSchedules,
      isOnApprovedLeave: true,
      isHoliday: false,
      now: new Date('2026-12-22T10:00:00+05:30'),
    });
    expect(onLeave?.status).toBe(AttendanceStatus.ON_LEAVE);
  });

  describe('OT confirmation logic based on punch intervals', () => {
    it('treats a punch after shift end as TENTATIVE_OUT while within the confirmation interval', () => {
      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:10:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 25,
        now: new Date('2026-12-22T17:25:00+05:30'), // 15 min after 17:10 (< 25 min)
      });

      expect(result).not.toBeNull();
      expect(result!.otStatus).toBe('TENTATIVE_OUT');
      expect(result!.confirmedOutAt).toBeNull();
      expect(result!.tentativeOutAt?.toISOString()).toBe(
        new Date('2026-12-22T17:10:00+05:30').toISOString(),
      );
      expect(result!.otHours).toBe(0);
    });

    it('confirms out and stops OT when no punch arrives within the confirmation interval', () => {
      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:35:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 25,
        now: new Date('2026-12-22T18:05:00+05:30'), // 30 min after 17:35 (>= 25 min)
      });

      expect(result).not.toBeNull();
      expect(result!.otStatus).toBe('CONFIRMED_OUT');
      expect(result!.confirmedOutAt?.toISOString()).toBe(
        new Date('2026-12-22T17:35:00+05:30').toISOString(),
      );
      expect(result!.tentativeOutAt).toBeNull();
      expect(result!.otHours).toBe(0); // 17:35 is only 5 min past 30-min grace (17:30) -> 0h OT
      expect(result!.isCurrentlyIn).toBe(false);
    });

    it('continues OT as STILL_WORKING when another punch arrives within the confirmation interval', () => {
      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:10:00'), // tentative out
          punch('3', '2026-12-22T17:25:00'), // 15 min later (<= 25 min) -> still working
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 25,
        now: new Date('2026-12-22T18:05:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.otStatus).toBe('STILL_WORKING');
      expect(result!.confirmedOutAt).toBeNull();
      expect(result!.tentativeOutAt).toBeNull();
      expect(result!.isCurrentlyIn).toBe(true);
      expect(result!.otHours).toBe(0.5); // 18:05 - 17:30 (post-grace) = 35 min -> 0.5h live OT
    });

    it('confirms out on a subsequent punch after returning and credits full OT up to that punch', () => {
      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:10:00'), // tentative out
          punch('3', '2026-12-22T17:25:00'), // within 25m -> still working
          punch('4', '2026-12-22T18:10:00'), // new tentative out
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 25,
        now: new Date('2026-12-22T18:40:00+05:30'), // 30m after 18:10 -> confirmed out at 18:10
      });

      expect(result).not.toBeNull();
      expect(result!.otStatus).toBe('CONFIRMED_OUT');
      expect(result!.confirmedOutAt?.toISOString()).toBe(
        new Date('2026-12-22T18:10:00+05:30').toISOString(),
      );
      expect(result!.otHours).toBe(0.5); // 40 min past 17:30 grace -> 0.5h
    });

    it('does not calculate further OT for punches arriving after a confirmed out', () => {
      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T18:05:00'), // tentative out (35m past 17:30 grace -> 0.5h)
          punch('3', '2026-12-22T19:00:00'), // 55 min later (> 25m) -> 18:05 was already confirmed out
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 25,
        now: new Date('2026-12-22T19:30:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.otStatus).toBe('CONFIRMED_OUT');
      expect(result!.confirmedOutAt?.toISOString()).toBe(
        new Date('2026-12-22T18:05:00+05:30').toISOString(),
      );
      expect(result!.otHours).toBe(0.5); // frozen at 18:05 (0.5h), NOT 19:00 (1.5h)
    });

    it('applies the 30-min post-shift grace period and 30-min OT cycles across shift types', () => {
      // Shift end 17:00, leave at 17:35 -> 5 min past 17:30 grace -> 0h OT
      const withinFirstCycle = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:35:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        now: new Date('2026-12-22T18:00:00+05:30'),
      });
      expect(withinFirstCycle!.otConfirmationMinutes).toBe(20);
      expect(withinFirstCycle!.otStatus).toBe('CONFIRMED_OUT');
      expect(withinFirstCycle!.otHours).toBe(0);

      // Shift end 17:00, leave at 18:24 -> 54 min past 17:30 grace -> 0.5h OT (17:30–18:00)
      const oneCycle = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T18:24:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        now: new Date('2026-12-22T19:00:00+05:30'),
      });
      expect(oneCycle!.otHours).toBe(0.5);

      // Shift end 17:30, leave at 18:35 -> 35 min past 18:00 grace -> 0.5h OT (18:00–18:30)
      const shift530 = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:30:00'),
          punch('2', '2026-12-22T18:35:00'),
        ],
        schedules: [
          {
            dayOfWeek: 2,
            isWorking: true,
            startTime: '08:30',
            endTime: '17:30',
          },
        ],
        isOnApprovedLeave: false,
        isHoliday: false,
        now: new Date('2026-12-22T19:00:00+05:30'),
      });
      expect(shift530!.otHours).toBe(0.5);
    });

    it('respects a custom HR-configured confirmation interval', () => {
      // With 15-min interval, 20-min gap confirms out at 17:10.
      const strict = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:10:00'),
          punch('3', '2026-12-22T17:30:00'), // 20 min gap
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 15,
        now: new Date('2026-12-22T18:05:00+05:30'),
      });
      expect(strict!.otStatus).toBe('CONFIRMED_OUT');
      expect(strict!.confirmedOutAt?.toISOString()).toBe(
        new Date('2026-12-22T17:10:00+05:30').toISOString(),
      );
      expect(strict!.otHours).toBe(0);

      // With 30-min interval, same 20-min gap keeps employee STILL_WORKING.
      const relaxed = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T17:10:00'),
          punch('3', '2026-12-22T17:30:00'), // 20 min gap <= 30 min
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        otConfirmationMinutes: 30,
        now: new Date('2026-12-22T18:05:00+05:30'),
      });
      expect(relaxed!.otStatus).toBe('STILL_WORKING');
      expect(relaxed!.otHours).toBe(0.5);
    });
  });

  describe('Additional attendance & leave discrepancy scenarios', () => {
    it('flags full-day approved leave when employee reports to work as PRESENT_DURING_APPROVED_LEAVE', () => {
      const dayLeave: DailyLeaveInfo = {
        id: 'leave-1',
        type: LeaveType.CASUAL,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: true,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: null,
        startTime: null,
        endTime: null,
        durationMinutes: null,
        durationLabel: 'Full Day',
      };

      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:15:00'),
          punch('2', '2026-12-22T17:02:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: true,
        dayLeave,
        isHoliday: false,
        now: new Date('2026-12-22T19:00:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.isLeavePunch).toBe(true);
      expect(result!.leaveDiscrepancy).toBe('PRESENT_DURING_APPROVED_LEAVE');
      expect(result!.leaveInfo?.type).toBe(LeaveType.CASUAL);
      expect(result!.leaveInfo?.isApproved).toBe(true);
      expect(result!.checkIn).not.toBeNull();
    });

    it('flags full-day pending leave when employee reports to work as PRESENT_DURING_PENDING_LEAVE', () => {
      const dayLeave: DailyLeaveInfo = {
        id: 'leave-2',
        type: LeaveType.ANNUAL,
        status: LeaveStatus.PENDING_HOD,
        isApproved: false,
        isFullDay: true,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: null,
        startTime: null,
        endTime: null,
        durationMinutes: null,
        durationLabel: 'Full Day',
      };

      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [punch('1', '2026-12-22T07:58:00')],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave,
        isHoliday: false,
        now: new Date('2026-12-22T10:00:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.isLeavePunch).toBe(true);
      expect(result!.leaveDiscrepancy).toBe('PRESENT_DURING_PENDING_LEAVE');
      expect(result!.status).toBe(AttendanceStatus.PRESENT);
      expect(result!.leaveInfo?.isApproved).toBe(false);
    });

    it('adjusts expected reporting time for 08:00-09:00 short leave and marks 08:55 arrival as ON_TIME_ADJUSTED_SCHEDULE', () => {
      const dayLeave: DailyLeaveInfo = {
        id: 'leave-3',
        type: LeaveType.SHORT_LEAVE,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: false,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        startTime: '08:00',
        endTime: '09:00',
        durationMinutes: 60,
        durationLabel: '1 hour',
      };

      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:55:00'),
          punch('2', '2026-12-22T17:05:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave,
        isHoliday: false,
        now: new Date('2026-12-22T19:00:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.scheduledStartTime).toBe('08:00');
      expect(result!.adjustedStartTime).toBe('09:00');
      expect(result!.lateMinutes).toBe(0);
      expect(result!.status).toBe(AttendanceStatus.PRESENT);
      expect(result!.leaveDiscrepancy).toBe('ON_TIME_ADJUSTED_SCHEDULE');
      expect(result!.isLeavePunch).toBe(false);
    });

    it('flags arrival after adjusted reporting time (09:18 after 08:00-09:00 approved leave) as LATE_AFTER_APPROVED_LEAVE with 18 min late', () => {
      const dayLeave: DailyLeaveInfo = {
        id: 'leave-4',
        type: LeaveType.SHORT_LEAVE,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: false,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        startTime: '08:00',
        endTime: '09:00',
        durationMinutes: 60,
        durationLabel: '1 hour',
      };

      const result = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T09:18:00'),
          punch('2', '2026-12-22T17:05:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave,
        isHoliday: false,
        now: new Date('2026-12-22T19:00:00+05:30'),
      });

      expect(result).not.toBeNull();
      expect(result!.scheduledStartTime).toBe('08:00');
      expect(result!.adjustedStartTime).toBe('09:00');
      expect(result!.lateMinutes).toBe(18);
      expect(result!.status).toBe(AttendanceStatus.LATE);
      expect(result!.leaveDiscrepancy).toBe('LATE_AFTER_APPROVED_LEAVE');
    });

    it('flags arrival after pending time-based leave as LATE_AFTER_PENDING_LEAVE and handles afternoon half-day end adjustment', () => {
      const pendingShort: DailyLeaveInfo = {
        id: 'leave-5',
        type: LeaveType.CASUAL,
        status: LeaveStatus.PENDING_SUPERVISOR,
        isApproved: false,
        isFullDay: false,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        startTime: '08:00',
        endTime: '09:00',
        durationMinutes: 60,
        durationLabel: '1 hour',
      };

      const latePending = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [punch('1', '2026-12-22T09:12:00')],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave: pendingShort,
        isHoliday: false,
        now: new Date('2026-12-22T11:00:00+05:30'),
      });

      expect(latePending!.lateMinutes).toBe(12);
      expect(latePending!.leaveDiscrepancy).toBe('LATE_AFTER_PENDING_LEAVE');

      const afternoonHalf: DailyLeaveInfo = {
        id: 'leave-6',
        type: LeaveType.HALF_DAY,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: false,
        isHalfDay: true,
        halfDayPeriod: HalfDayPeriod.AFTERNOON,
        shortLeaveDuration: null,
        startTime: null,
        endTime: null,
        durationMinutes: 270,
        durationLabel: 'Half Day (Afternoon)',
      };

      const afternoonResult = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T07:55:00'),
          punch('2', '2026-12-22T12:35:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave: afternoonHalf,
        isHoliday: false,
        now: new Date('2026-12-22T18:00:00+05:30'),
      });

      expect(afternoonResult!.adjustedEndTime).toBe('12:30');
      expect(afternoonResult!.earlyLeaveMinutes).toBe(0);
      expect(afternoonResult!.lateMinutes).toBe(0);
      expect(afternoonResult!.leaveDiscrepancy).toBe(
        'ON_TIME_ADJUSTED_SCHEDULE',
      );

      // Afternoon leave with early exit (12:00 vs 12:30) is NOT marked ON_TIME_ADJUSTED_SCHEDULE
      const afternoonEarlyExit = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T07:55:00'),
          punch('2', '2026-12-22T12:00:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave: afternoonHalf,
        isHoliday: false,
        now: new Date('2026-12-22T18:00:00+05:30'),
      });
      expect(afternoonEarlyExit!.earlyLeaveMinutes).toBe(30);
      expect(afternoonEarlyExit!.leaveDiscrepancy).toBeNull();
    });

    it('does not mark weekend off-days as ON_LEAVE or isLeavePunch for multi-day leaves, and subtracts mid-day short leave from intermediate time', () => {
      const fullDayLeave: DailyLeaveInfo = {
        id: 'leave-weekend',
        type: LeaveType.ANNUAL,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: true,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: null,
        startTime: null,
        endTime: null,
        durationMinutes: null,
        durationLabel: 'Full Day',
      };

      // 2026-12-26 is Saturday (non-working day in defaultSchedules)
      const saturdayNoPunch = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-26',
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: true,
        dayLeave: fullDayLeave,
        isHoliday: false,
        now: new Date('2026-12-27T10:00:00+05:30'),
      });
      expect(saturdayNoPunch).toBeNull();

      // Mid-day short leave 10:00-11:00 (60 min) subtracted from 60-min mid-out -> 0 intermediate mins
      const middayShort: DailyLeaveInfo = {
        id: 'leave-mid',
        type: LeaveType.SHORT_LEAVE,
        status: LeaveStatus.APPROVED,
        isApproved: true,
        isFullDay: false,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        startTime: '10:00',
        endTime: '11:00',
        durationMinutes: 60,
        durationLabel: '1 hour',
      };
      const middayRes = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [
          punch('1', '2026-12-22T08:00:00'),
          punch('2', '2026-12-22T10:00:00'),
          punch('3', '2026-12-22T11:00:00'),
          punch('4', '2026-12-22T17:00:00'),
        ],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave: middayShort,
        isHoliday: false,
        now: new Date('2026-12-22T18:00:00+05:30'),
      });
      expect(middayRes!.intermediateMinutes).toBe(0);
      expect(middayRes!.lateMinutes).toBe(0);
    });
  });

  describe('Unexcused absence detection edge cases', () => {
    it('does not mark working days before an employee joinedAt date as ABSENT', () => {
      const beforeJoining = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-18', // Friday before Dec 21 join date
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        joinedAtDateKey: '2026-12-21',
        now: new Date('2026-12-28T10:00:00+05:30'),
      });
      expect(beforeJoining).toBeNull();

      const afterJoining = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22', // Tuesday after Dec 21 join date
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        joinedAtDateKey: '2026-12-21',
        now: new Date('2026-12-28T10:00:00+05:30'),
      });
      expect(afterJoining?.status).toBe(AttendanceStatus.ABSENT);
    });

    it('only marks today as ABSENT after shift ends when no punch and no approved leave exist', () => {
      const duringShift = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        now: new Date('2026-12-22T14:00:00+05:30'), // before 17:00 shift end
      });
      expect(duringShift).toBeNull();

      const afterShift = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-22',
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        isHoliday: false,
        now: new Date('2026-12-22T17:15:00+05:30'), // after 17:00 shift end
      });
      expect(afterShift?.status).toBe(AttendanceStatus.ABSENT);
    });

    it('flags ABSENT with leaveInfo when leave is still pending approval and no punch exists', () => {
      const pendingLeave: DailyLeaveInfo = {
        id: 'leave-pending',
        type: LeaveType.CASUAL,
        status: LeaveStatus.PENDING_SUPERVISOR,
        isApproved: false,
        isFullDay: true,
        isHalfDay: false,
        halfDayPeriod: null,
        shortLeaveDuration: null,
        startTime: null,
        endTime: null,
        durationMinutes: null,
        durationLabel: 'Full Day',
      };
      const res = computeDailyAttendance({
        userId: 'u1',
        dateKey: '2026-12-21',
        rawPunches: [],
        schedules: defaultSchedules,
        isOnApprovedLeave: false,
        dayLeave: pendingLeave,
        isHoliday: false,
        now: new Date('2026-12-22T10:00:00+05:30'),
      });
      expect(res?.status).toBe(AttendanceStatus.ABSENT);
      expect(res?.leaveInfo?.status).toBe(LeaveStatus.PENDING_SUPERVISOR);
    });
  });
});
