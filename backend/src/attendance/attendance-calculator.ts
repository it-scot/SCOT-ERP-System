import {
  AttendanceStatus,
  HalfDayPeriod,
  LeaveStatus,
  LeaveType,
  ShortLeaveDuration,
} from '@prisma/client';
import { RawBiometricPunch } from './biometric-db.service';

export type PunchDirection = 'IN' | 'OUT';

export type OtConfirmationStatus =
  'NONE' | 'STILL_WORKING' | 'TENTATIVE_OUT' | 'CONFIRMED_OUT';

export const DEFAULT_OT_CONFIRMATION_MINUTES = 20;

export type LeaveAttendanceDiscrepancy =
  | 'PRESENT_DURING_APPROVED_LEAVE'
  | 'PRESENT_DURING_PENDING_LEAVE'
  | 'ON_TIME_ADJUSTED_SCHEDULE'
  | 'LATE_AFTER_APPROVED_LEAVE'
  | 'LATE_AFTER_PENDING_LEAVE';

export type DailyLeaveInfo = {
  id: string;
  type: LeaveType;
  status: LeaveStatus;
  isApproved: boolean;
  isFullDay: boolean;
  isHalfDay: boolean;
  halfDayPeriod: HalfDayPeriod | null;
  shortLeaveDuration: ShortLeaveDuration | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  durationLabel: string;
};

export type AttendancePunchDto = {
  id: string;
  time: string;
  direction: PunchDirection;
  readerName: string | null;
  deviceName: string | null;
  verifyMode: string | null;
};

export type AttendanceSessionDto = {
  inTime: string;
  outTime: string | null;
  durationMinutes: number;
  isOpen: boolean;
};

export type ComputedAttendanceRecord = {
  id: string;
  userId: string;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  otHours: number;
  otPay: number;
  isDoubleOt: boolean;
  status: AttendanceStatus;
  isOffDayPunch: boolean;
  isLeavePunch: boolean;
  leaveInfo: DailyLeaveInfo | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
  adjustedStartTime: string | null;
  adjustedEndTime: string | null;
  leaveDiscrepancy: LeaveAttendanceDiscrepancy | null;
  punches: AttendancePunchDto[];
  sessions: AttendanceSessionDto[];
  intermediateCount: number;
  workedMinutes: number;
  breakMinutes: number;
  intermediateMinutes: number;
  isCurrentlyIn: boolean;
  offDayWorkApproved: boolean;
  otStatus: OtConfirmationStatus;
  confirmedOutAt: Date | null;
  tentativeOutAt: Date | null;
  otConfirmationMinutes: number;
};

export type ScheduleEntry = {
  dayOfWeek: number; // 1 = Mon ... 7 = Sun
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  isWorking: boolean;
};

const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000; // Asia/Colombo UTC+05:30
const DOUBLE_TAP_WINDOW_MS = 60_000; // ignore accidental duplicate punch within 60s
const OT_GRACE_MINUTES = 30;
const OT_CYCLE_MINUTES = 30;

/** Convert a Date into `YYYY-MM-DD` in Asia/Colombo time. */
export function toColomboDateKey(date: Date): string {
  const shifted = new Date(date.getTime() + COLOMBO_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Minutes since midnight in Asia/Colombo time (0..1439). */
export function toColomboMinutes(date: Date): number {
  const shifted = new Date(date.getTime() + COLOMBO_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** ISO day of week in Asia/Colombo (1 = Mon .. 7 = Sun). */
export function colomboDayOfWeek(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

/** Parse `"HH:mm"` into minutes from midnight. */
function parseHm(value: string): number {
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/** Format minutes from midnight into `"HH:mm"`. */
export function formatHm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function shortLeaveMinutes(duration: ShortLeaveDuration | null): number | null {
  if (duration === ShortLeaveDuration.MIN_30) return 30;
  if (duration === ShortLeaveDuration.HOUR_1) return 60;
  if (duration === ShortLeaveDuration.HOUR_1_5) return 90;
  return null;
}

function parseOptionalHm(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d{1,2}:\d{2}$/.test(trimmed)) return null;
  const [h, m] = trimmed.split(':').map(Number);
  if (
    !Number.isFinite(h) ||
    !Number.isFinite(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return null;
  }
  return h * 60 + m;
}

/**
 * Resolve the effective time window and adjusted shift start/end times for a
 * time-based leave (short leave or half-day leave) against a scheduled shift.
 */
export function resolveTimeBasedLeaveAdjustment(
  dayLeave: DailyLeaveInfo,
  shiftStartMins: number,
  shiftEndMins: number,
): {
  effectiveStartMins: number;
  effectiveEndMins: number;
  adjustedStartTime: string | null;
  adjustedEndTime: string | null;
  resolvedStartTime: string | null;
  resolvedEndTime: string | null;
  resolvedDurationMinutes: number | null;
} {
  const shiftLength = Math.max(60, shiftEndMins - shiftStartMins);
  const halfShiftMins = Math.round(shiftLength / 2);

  let leaveStartMins = parseOptionalHm(dayLeave.startTime);
  let leaveEndMins = parseOptionalHm(dayLeave.endTime);

  const fallbackDuration =
    dayLeave.durationMinutes ??
    shortLeaveMinutes(dayLeave.shortLeaveDuration) ??
    (dayLeave.isHalfDay ? halfShiftMins : null);

  if (leaveStartMins !== null && leaveEndMins === null && fallbackDuration) {
    leaveEndMins = Math.min(shiftEndMins, leaveStartMins + fallbackDuration);
  } else if (
    leaveStartMins === null &&
    leaveEndMins !== null &&
    fallbackDuration
  ) {
    leaveStartMins = Math.max(shiftStartMins, leaveEndMins - fallbackDuration);
  } else if (leaveStartMins === null && leaveEndMins === null) {
    if (dayLeave.isHalfDay) {
      if (dayLeave.halfDayPeriod === HalfDayPeriod.AFTERNOON) {
        leaveStartMins = shiftEndMins - halfShiftMins;
        leaveEndMins = shiftEndMins;
      } else {
        leaveStartMins = shiftStartMins;
        leaveEndMins = shiftStartMins + halfShiftMins;
      }
    } else if (fallbackDuration && fallbackDuration < shiftLength) {
      leaveStartMins = shiftStartMins;
      leaveEndMins = Math.min(shiftEndMins, shiftStartMins + fallbackDuration);
    }
  }

  let effectiveStartMins = shiftStartMins;
  let effectiveEndMins = shiftEndMins;
  let adjustedStartTime: string | null = null;
  let adjustedEndTime: string | null = null;

  if (
    leaveStartMins !== null &&
    leaveEndMins !== null &&
    leaveEndMins > leaveStartMins
  ) {
    // Leave covers start of shift -> push expected reporting time forward to leave end
    if (
      leaveStartMins <= shiftStartMins + 5 &&
      leaveEndMins > shiftStartMins &&
      leaveEndMins < shiftEndMins
    ) {
      effectiveStartMins = leaveEndMins;
      adjustedStartTime = formatHm(leaveEndMins);
    }
    // Leave covers end of shift -> pull expected departure time earlier to leave start
    else if (
      leaveEndMins >= shiftEndMins - 5 &&
      leaveStartMins < shiftEndMins &&
      leaveStartMins > shiftStartMins
    ) {
      effectiveEndMins = leaveStartMins;
      adjustedEndTime = formatHm(leaveStartMins);
    }
  }

  const resolvedDurationMinutes =
    leaveStartMins !== null &&
    leaveEndMins !== null &&
    leaveEndMins > leaveStartMins
      ? leaveEndMins - leaveStartMins
      : fallbackDuration;

  return {
    effectiveStartMins,
    effectiveEndMins,
    adjustedStartTime,
    adjustedEndTime,
    resolvedStartTime:
      leaveStartMins !== null ? formatHm(leaveStartMins) : dayLeave.startTime,
    resolvedEndTime:
      leaveEndMins !== null ? formatHm(leaveEndMins) : dayLeave.endTime,
    resolvedDurationMinutes,
  };
}

const IPV4_PATTERN = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;

function sanitizeLabel(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || IPV4_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/**
 * Deduplicate rapid double-taps within 60 seconds and assign IN/OUT directions:
 * - First event_time of the day is always First IN
 * - Last event_time of the day (when 2+ punches exist) is always Last OUT
 * - Punches in between are logged as intermediate OUT/IN punches
 */
function normalizeDayPunches(raw: RawBiometricPunch[]): AttendancePunchDto[] {
  const sorted = [...raw].sort(
    (a, b) => a.eventTime.getTime() - b.eventTime.getTime(),
  );

  const deduped: RawBiometricPunch[] = [];
  for (const punch of sorted) {
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      punch.eventTime.getTime() - prev.eventTime.getTime() <
        DOUBLE_TAP_WINDOW_MS
    ) {
      continue;
    }
    deduped.push(punch);
  }

  return deduped.map((punch, index) => {
    let direction: PunchDirection;
    if (index === 0) {
      direction = 'IN';
    } else if (index === deduped.length - 1) {
      direction = 'OUT';
    } else {
      direction = index % 2 === 1 ? 'OUT' : 'IN';
    }

    return {
      id: punch.id,
      time: punch.eventTime.toISOString(),
      direction,
      readerName: sanitizeLabel(punch.readerName),
      deviceName: null,
      verifyMode: punch.verifyMode,
    };
  });
}

/**
 * Build daily duration from First IN to Last OUT (or Now if today with 1 punch)
 * and keep intermediate punch sessions clean without misclassifying internal
 * door-access events as breaks.
 */
function buildSessions(
  punches: AttendancePunchDto[],
  isToday: boolean,
  now: Date,
): {
  sessions: AttendanceSessionDto[];
  workedMinutes: number;
  breakMinutes: number;
  isCurrentlyIn: boolean;
} {
  if (punches.length === 0) {
    return {
      sessions: [],
      workedMinutes: 0,
      breakMinutes: 0,
      isCurrentlyIn: false,
    };
  }

  const firstIn = new Date(punches[0].time);
  const hasOut = punches.length >= 2;
  const lastOut = hasOut ? new Date(punches[punches.length - 1].time) : null;
  const isCurrentlyIn = isToday && !hasOut;

  const workedMinutes = lastOut
    ? Math.max(0, Math.round((lastOut.getTime() - firstIn.getTime()) / 60_000))
    : isToday && now.getTime() > firstIn.getTime()
      ? Math.max(0, Math.round((now.getTime() - firstIn.getTime()) / 60_000))
      : 0;

  const sessions: AttendanceSessionDto[] = [
    {
      inTime: firstIn.toISOString(),
      outTime: lastOut ? lastOut.toISOString() : null,
      durationMinutes: workedMinutes,
      isOpen: !lastOut,
    },
  ];

  return { sessions, workedMinutes, breakMinutes: 0, isCurrentlyIn };
}

export type OtConfirmationResult = {
  status: OtConfirmationStatus;
  confirmedOutAt: Date | null;
  tentativeOutAt: Date | null;
  effectiveOtEndTime: Date | null;
  hasPostShiftPunch: boolean;
};

/**
 * Evaluate post-shift punches using the confirmation interval rule:
 * 1. First punch after shift end is treated as a tentative out.
 * 2. Wait `intervalMinutes` (default 25 min).
 * 3. If another punch arrives within the interval, the employee is still working — continue OT.
 * 4. If no punch arrives within the interval, confirm the out and stop OT at that tentative punch.
 * 5. After a confirmed out, do not calculate further OT.
 */
export function evaluatePostShiftOt(input: {
  punches: AttendancePunchDto[];
  shiftEndMins: number;
  isToday: boolean;
  isOffDayPunch: boolean;
  now: Date;
  intervalMinutes?: number;
}): OtConfirmationResult {
  const intervalMinutes =
    Number.isFinite(input.intervalMinutes) && (input.intervalMinutes ?? 0) >= 1
      ? Math.round(input.intervalMinutes!)
      : DEFAULT_OT_CONFIRMATION_MINUTES;
  const intervalMs = intervalMinutes * 60_000;

  if (input.punches.length === 0 || input.isOffDayPunch) {
    return {
      status: 'NONE',
      confirmedOutAt: null,
      tentativeOutAt: null,
      effectiveOtEndTime: null,
      hasPostShiftPunch: false,
    };
  }

  // First punch of the day is always First IN; only subsequent punches at/after shift end can be tentative outs.
  const postShift = input.punches
    .slice(1)
    .filter((p) => toColomboMinutes(new Date(p.time)) >= input.shiftEndMins);

  if (postShift.length === 0) {
    if (input.isToday && toColomboMinutes(input.now) >= input.shiftEndMins) {
      return {
        status: 'STILL_WORKING',
        confirmedOutAt: null,
        tentativeOutAt: null,
        effectiveOtEndTime: null,
        hasPostShiftPunch: false,
      };
    }
    return {
      status: 'NONE',
      confirmedOutAt: null,
      tentativeOutAt: null,
      effectiveOtEndTime: null,
      hasPostShiftPunch: false,
    };
  }

  let tentative: Date | null = null;
  for (let i = 0; i < postShift.length; i += 1) {
    const punchTime = new Date(postShift[i].time);
    if (!tentative) {
      tentative = punchTime;
    } else {
      const gapMs = punchTime.getTime() - tentative.getTime();
      if (gapMs <= intervalMs) {
        // Another punch arrived within the interval -> still working, continue OT.
        tentative = null;
      } else {
        // No punch arrived within the interval -> out confirmed at `tentative`, stop OT.
        return {
          status: 'CONFIRMED_OUT',
          confirmedOutAt: tentative,
          tentativeOutAt: null,
          effectiveOtEndTime: tentative,
          hasPostShiftPunch: true,
        };
      }
    }
  }

  if (tentative) {
    const elapsedMs = input.now.getTime() - tentative.getTime();
    if (!input.isToday || elapsedMs >= intervalMs) {
      return {
        status: 'CONFIRMED_OUT',
        confirmedOutAt: tentative,
        tentativeOutAt: null,
        effectiveOtEndTime: tentative,
        hasPostShiftPunch: true,
      };
    }
    return {
      status: 'TENTATIVE_OUT',
      confirmedOutAt: null,
      tentativeOutAt: tentative,
      effectiveOtEndTime: tentative,
      hasPostShiftPunch: true,
    };
  }

  const lastPostShift = new Date(postShift[postShift.length - 1].time);
  if (input.isToday) {
    return {
      status: 'STILL_WORKING',
      confirmedOutAt: null,
      tentativeOutAt: null,
      effectiveOtEndTime:
        input.now.getTime() > lastPostShift.getTime()
          ? input.now
          : lastPostShift,
      hasPostShiftPunch: true,
    };
  }

  return {
    status: 'CONFIRMED_OUT',
    confirmedOutAt: lastPostShift,
    tentativeOutAt: null,
    effectiveOtEndTime: lastPostShift,
    hasPostShiftPunch: true,
  };
}

/**
 * Compute a single employee's daily attendance record for a given `dateKey`
 * (`YYYY-MM-DD` in Asia/Colombo) from raw biometric punches, shift schedule,
 * approved/pending leave (full-day or time-based), and campus holiday flags.
 */
export function computeDailyAttendance(input: {
  userId: string;
  dateKey: string;
  rawPunches: RawBiometricPunch[];
  schedules: ScheduleEntry[];
  isOnApprovedLeave: boolean;
  dayLeave?: DailyLeaveInfo | null;
  isHoliday: boolean;
  isOffDayWorkApproved?: boolean;
  otConfirmationMinutes?: number;
  joinedAtDateKey?: string | null;
  now?: Date;
}): ComputedAttendanceRecord | null {
  const now = input.now ?? new Date();
  const otConfirmationMinutes =
    Number.isFinite(input.otConfirmationMinutes) &&
    (input.otConfirmationMinutes ?? 0) >= 1
      ? Math.round(input.otConfirmationMinutes!)
      : DEFAULT_OT_CONFIRMATION_MINUTES;
  const todayKey = toColomboDateKey(now);
  const isToday = input.dateKey === todayKey;
  const [y, m, d] = input.dateKey.split('-').map(Number);
  const dateUtc = new Date(Date.UTC(y, m - 1, d));

  const dow = colomboDayOfWeek(input.dateKey);
  const schedule = input.schedules.find((s) => s.dayOfWeek === dow) ?? {
    dayOfWeek: dow,
    startTime: '08:00',
    endTime: '17:00',
    isWorking: dow >= 1 && dow <= 5,
  };

  const shiftStartMins = parseHm(schedule.startTime);
  const shiftEndMins = parseHm(schedule.endTime);
  const scheduledStartTime = schedule.isWorking ? schedule.startTime : null;
  const scheduledEndTime = schedule.isWorking ? schedule.endTime : null;

  const dayLeave = input.dayLeave ?? null;
  const isScheduledWorkDay = schedule.isWorking && !input.isHoliday;
  const hasFullDayLeave =
    isScheduledWorkDay &&
    (dayLeave ? dayLeave.isFullDay : Boolean(input.isOnApprovedLeave));
  const hasApprovedFullDayLeave =
    isScheduledWorkDay &&
    (dayLeave
      ? dayLeave.isFullDay && dayLeave.isApproved
      : Boolean(input.isOnApprovedLeave));
  const hasTimeBasedLeave = Boolean(
    isScheduledWorkDay && dayLeave && !dayLeave.isFullDay,
  );

  const timeLeaveAdjustment =
    hasTimeBasedLeave && dayLeave && schedule.isWorking
      ? resolveTimeBasedLeaveAdjustment(dayLeave, shiftStartMins, shiftEndMins)
      : null;

  const enrichedLeaveInfo: DailyLeaveInfo | null = dayLeave
    ? {
        ...dayLeave,
        startTime: timeLeaveAdjustment?.resolvedStartTime ?? dayLeave.startTime,
        endTime: timeLeaveAdjustment?.resolvedEndTime ?? dayLeave.endTime,
        durationMinutes:
          timeLeaveAdjustment?.resolvedDurationMinutes ??
          dayLeave.durationMinutes,
      }
    : null;

  const punches = normalizeDayPunches(input.rawPunches);

  // No punches on this day
  if (punches.length === 0) {
    if (input.isHoliday) {
      return emptyRecord(
        input.userId,
        input.dateKey,
        dateUtc,
        AttendanceStatus.HOLIDAY,
        otConfirmationMinutes,
        { scheduledStartTime, scheduledEndTime },
      );
    }
    if (hasApprovedFullDayLeave) {
      return emptyRecord(
        input.userId,
        input.dateKey,
        dateUtc,
        AttendanceStatus.ON_LEAVE,
        otConfirmationMinutes,
        {
          leaveInfo: enrichedLeaveInfo,
          scheduledStartTime,
          scheduledEndTime,
        },
      );
    }
    if (input.joinedAtDateKey && input.dateKey < input.joinedAtDateKey) {
      return null;
    }
    const shiftEndedToday = isToday && toColomboMinutes(now) >= shiftEndMins;
    if (schedule.isWorking && (input.dateKey < todayKey || shiftEndedToday)) {
      return emptyRecord(
        input.userId,
        input.dateKey,
        dateUtc,
        AttendanceStatus.ABSENT,
        otConfirmationMinutes,
        {
          leaveInfo: enrichedLeaveInfo,
          scheduledStartTime,
          scheduledEndTime,
          adjustedStartTime: timeLeaveAdjustment?.adjustedStartTime ?? null,
          adjustedEndTime: timeLeaveAdjustment?.adjustedEndTime ?? null,
        },
      );
    }
    return null;
  }

  const checkIn = new Date(punches[0].time);
  const lastPunch = punches[punches.length - 1];
  const checkOut =
    punches.length >= 2 || lastPunch.direction === 'OUT'
      ? new Date(lastPunch.time)
      : null;

  const {
    sessions,
    workedMinutes,
    isCurrentlyIn: baseCurrentlyIn,
  } = buildSessions(punches, isToday, now);

  const checkInMins = toColomboMinutes(checkIn);
  const checkOutMins = checkOut ? toColomboMinutes(checkOut) : null;

  const offDayWorkApproved = Boolean(input.isOffDayWorkApproved);
  const isOffDayPunch =
    (!schedule.isWorking || input.isHoliday) && !offDayWorkApproved;
  let intermediateMinutes = intermediateMinutesFromPunches(punches);
  // Subtract mid-day approved/applied short-leave window from intermediate out time
  // so an employee stepping out during their approved 10:00-11:00 short leave is not penalized.
  if (
    hasTimeBasedLeave &&
    !isOffDayPunch &&
    timeLeaveAdjustment &&
    !timeLeaveAdjustment.adjustedStartTime &&
    !timeLeaveAdjustment.adjustedEndTime &&
    timeLeaveAdjustment.resolvedDurationMinutes
  ) {
    intermediateMinutes = Math.max(
      0,
      intermediateMinutes - timeLeaveAdjustment.resolvedDurationMinutes,
    );
  }

  const effectiveShiftStartMins =
    !isOffDayPunch && timeLeaveAdjustment
      ? timeLeaveAdjustment.effectiveStartMins
      : shiftStartMins;
  const effectiveShiftEndMins =
    !isOffDayPunch && timeLeaveAdjustment
      ? timeLeaveAdjustment.effectiveEndMins
      : shiftEndMins;

  const lateMinutes =
    !isOffDayPunch && checkInMins > effectiveShiftStartMins
      ? checkInMins - effectiveShiftStartMins
      : 0;
  const earlyLeaveMinutes =
    !isOffDayPunch &&
    checkOutMins !== null &&
    checkOutMins < effectiveShiftEndMins
      ? effectiveShiftEndMins - checkOutMins
      : 0;

  const otEval = evaluatePostShiftOt({
    punches,
    shiftEndMins,
    isToday,
    isOffDayPunch,
    now,
    intervalMinutes: otConfirmationMinutes,
  });

  // OT credited in 30-min (0.5h) cycles after a 30-min post-shift grace period
  // (or full worked hours on an off-day).
  // After a confirmed out, OT stops at `confirmedOutAt` and further punches do not add OT.
  let otHours = 0;
  if (isOffDayPunch) {
    otHours = Math.floor(workedMinutes / OT_CYCLE_MINUTES) * 0.5;
  } else if (otEval.effectiveOtEndTime !== null) {
    const otEndMins = toColomboMinutes(otEval.effectiveOtEndTime);
    const otStartMins = shiftEndMins + OT_GRACE_MINUTES;
    if (otEndMins > otStartMins) {
      otHours = Math.floor((otEndMins - otStartMins) / OT_CYCLE_MINUTES) * 0.5;
    }
  }

  const isCurrentlyIn =
    baseCurrentlyIn || (isToday && otEval.status === 'STILL_WORKING');

  const status: AttendanceStatus =
    lateMinutes > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

  const isLeavePunch = hasFullDayLeave;
  let leaveDiscrepancy: LeaveAttendanceDiscrepancy | null = null;
  if (hasFullDayLeave) {
    leaveDiscrepancy = hasApprovedFullDayLeave
      ? 'PRESENT_DURING_APPROVED_LEAVE'
      : 'PRESENT_DURING_PENDING_LEAVE';
  } else if (hasTimeBasedLeave && !isOffDayPunch && dayLeave) {
    const adjustedStart = Boolean(timeLeaveAdjustment?.adjustedStartTime);
    const adjustedEnd = Boolean(timeLeaveAdjustment?.adjustedEndTime);
    if (adjustedStart && lateMinutes > 0) {
      leaveDiscrepancy = dayLeave.isApproved
        ? 'LATE_AFTER_APPROVED_LEAVE'
        : 'LATE_AFTER_PENDING_LEAVE';
    } else if (
      (adjustedStart && lateMinutes === 0) ||
      (adjustedEnd && lateMinutes === 0 && earlyLeaveMinutes === 0)
    ) {
      leaveDiscrepancy = 'ON_TIME_ADJUSTED_SCHEDULE';
    }
  }

  const intermediateCount = Math.max(0, punches.length - (checkOut ? 2 : 1));

  return {
    id: `bio-${input.userId}-${input.dateKey}`,
    userId: input.userId,
    date: dateUtc,
    checkIn,
    checkOut,
    lateMinutes,
    earlyLeaveMinutes,
    otHours,
    otPay: 0,
    isDoubleOt: input.isHoliday && otHours > 0,
    status,
    isOffDayPunch,
    isLeavePunch,
    leaveInfo: enrichedLeaveInfo,
    scheduledStartTime,
    scheduledEndTime,
    adjustedStartTime: timeLeaveAdjustment?.adjustedStartTime ?? null,
    adjustedEndTime: timeLeaveAdjustment?.adjustedEndTime ?? null,
    leaveDiscrepancy,
    punches,
    sessions,
    intermediateCount,
    workedMinutes,
    breakMinutes: intermediateMinutes,
    intermediateMinutes,
    isCurrentlyIn,
    offDayWorkApproved,
    otStatus: otEval.status,
    confirmedOutAt: otEval.confirmedOutAt,
    tentativeOutAt: otEval.tentativeOutAt,
    otConfirmationMinutes,
  };
}

/** Minutes spent outside between a mid OUT and the following mid IN. */
export function intermediateMinutesFromPunches(
  punches: AttendancePunchDto[],
): number {
  let total = 0;
  for (let index = 1; index < punches.length - 1; index += 1) {
    const current = punches[index];
    const next = punches[index + 1];
    if (current?.direction === 'OUT' && next?.direction === 'IN') {
      total += Math.max(
        0,
        Math.round(
          (new Date(next.time).getTime() - new Date(current.time).getTime()) /
            60_000,
        ),
      );
    }
  }
  return total;
}

function emptyRecord(
  userId: string,
  dateKey: string,
  date: Date,
  status: AttendanceStatus,
  otConfirmationMinutes = DEFAULT_OT_CONFIRMATION_MINUTES,
  extra?: {
    leaveInfo?: DailyLeaveInfo | null;
    scheduledStartTime?: string | null;
    scheduledEndTime?: string | null;
    adjustedStartTime?: string | null;
    adjustedEndTime?: string | null;
  },
): ComputedAttendanceRecord {
  return {
    id: `bio-${userId}-${dateKey}`,
    userId,
    date,
    checkIn: null,
    checkOut: null,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    otHours: 0,
    otPay: 0,
    isDoubleOt: false,
    status,
    isOffDayPunch: false,
    isLeavePunch: false,
    leaveInfo: extra?.leaveInfo ?? null,
    scheduledStartTime: extra?.scheduledStartTime ?? null,
    scheduledEndTime: extra?.scheduledEndTime ?? null,
    adjustedStartTime: extra?.adjustedStartTime ?? null,
    adjustedEndTime: extra?.adjustedEndTime ?? null,
    leaveDiscrepancy: null,
    punches: [],
    sessions: [],
    intermediateCount: 0,
    workedMinutes: 0,
    breakMinutes: 0,
    intermediateMinutes: 0,
    isCurrentlyIn: false,
    offDayWorkApproved: false,
    otStatus: 'NONE',
    confirmedOutAt: null,
    tentativeOutAt: null,
    otConfirmationMinutes,
  };
}
