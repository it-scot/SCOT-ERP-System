import { AttendanceStatus } from '@prisma/client';
import { computeDailyAttendance } from './attendance-calculator';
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
    expect(result!.otHours).toBe(1); // 65 min past 17:00 -> 2 x 0.5h blocks
    expect(result!.punches).toHaveLength(4);
    expect(result!.intermediateCount).toBe(2);
    expect(result!.workedMinutes).toBe(590); // 08:15 -> 18:05 = 9h 50m = 590m
    expect(result!.breakMinutes).toBe(45);
    expect(result!.intermediateMinutes).toBe(45);
    expect(result!.punches.every((p) => p.readerName === null && p.deviceName === null)).toBe(true);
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
});
