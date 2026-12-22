import { AttendanceStatus } from '@prisma/client';
import { RawBiometricPunch } from './biometric-db.service';

export type PunchDirection = 'IN' | 'OUT';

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
  punches: AttendancePunchDto[];
  sessions: AttendanceSessionDto[];
  intermediateCount: number;
  workedMinutes: number;
  breakMinutes: number;
  isCurrentlyIn: boolean;
};

export type ScheduleEntry = {
  dayOfWeek: number; // 1 = Mon ... 7 = Sun
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  isWorking: boolean;
};

const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000; // Asia/Colombo UTC+05:30
const DOUBLE_TAP_WINDOW_MS = 60_000; // ignore accidental duplicate punch within 60s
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

/**
 * Determine whether a single punch is IN or OUT from reader metadata when
 * available, otherwise `null` so we fall back to alternating IN/OUT order.
 */
function inferExplicitDirection(punch: RawBiometricPunch): PunchDirection | null {
  const state = (punch.readerState ?? '').trim().toLowerCase();
  if (state === '0' || state === 'in' || state === 'check-in' || state === 'checkin') {
    return 'IN';
  }
  if (state === '1' || state === 'out' || state === 'check-out' || state === 'checkout') {
    return 'OUT';
  }

  const reader = `${punch.readerName ?? ''} ${punch.eventName ?? ''}`.toLowerCase();
  if (/\b(in|entry|enter)\b/.test(reader) && !/\b(out|exit)\b/.test(reader)) {
    return 'IN';
  }
  if (/\b(out|exit)\b/.test(reader) && !/\b(in|entry|enter)\b/.test(reader)) {
    return 'OUT';
  }

  return null;
}

/**
 * Deduplicate rapid double-taps within 60 seconds and assign IN/OUT directions.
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
      punch.eventTime.getTime() - prev.eventTime.getTime() < DOUBLE_TAP_WINDOW_MS
    ) {
      continue;
    }
    deduped.push(punch);
  }

  let nextFallback: PunchDirection = 'IN';
  return deduped.map((punch) => {
    const explicit = inferExplicitDirection(punch);
    const direction = explicit ?? nextFallback;
    nextFallback = direction === 'IN' ? 'OUT' : 'IN';
    return {
      id: punch.id,
      time: punch.eventTime.toISOString(),
      direction,
      readerName: punch.readerName,
      deviceName: punch.deviceName,
      verifyMode: punch.verifyMode,
    };
  });
}

/**
 * Pair normalized IN/OUT punches into work sessions and compute worked & break
 * durations.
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
  const sessions: AttendanceSessionDto[] = [];
  let openIn: Date | null = null;

  for (const punch of punches) {
    const punchTime = new Date(punch.time);
    if (punch.direction === 'IN') {
      if (!openIn) {
        openIn = punchTime;
      }
    } else {
      if (openIn) {
        const mins = Math.max(
          0,
          Math.round((punchTime.getTime() - openIn.getTime()) / 60_000),
        );
        sessions.push({
          inTime: openIn.toISOString(),
          outTime: punchTime.toISOString(),
          durationMinutes: mins,
          isOpen: false,
        });
        openIn = null;
      }
    }
  }

  let isCurrentlyIn = false;
  if (openIn) {
    isCurrentlyIn = isToday;
    const endRef = isToday && now.getTime() > openIn.getTime() ? now : openIn;
    const mins = isToday
      ? Math.max(0, Math.round((endRef.getTime() - openIn.getTime()) / 60_000))
      : 0;
    sessions.push({
      inTime: openIn.toISOString(),
      outTime: null,
      durationMinutes: mins,
      isOpen: true,
    });
  }

  const workedMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);

  let breakMinutes = 0;
  for (let i = 1; i < sessions.length; i += 1) {
    const prevOut = sessions[i - 1].outTime;
    if (!prevOut) continue;
    const gap = Math.round(
      (new Date(sessions[i].inTime).getTime() - new Date(prevOut).getTime()) /
        60_000,
    );
    if (gap > 0) breakMinutes += gap;
  }

  return { sessions, workedMinutes, breakMinutes, isCurrentlyIn };
}

/**
 * Compute a single employee's daily attendance record for a given `dateKey`
 * (`YYYY-MM-DD` in Asia/Colombo) from raw biometric punches, shift schedule,
 * approved leave, and campus holiday flags.
 */
export function computeDailyAttendance(input: {
  userId: string;
  dateKey: string;
  rawPunches: RawBiometricPunch[];
  schedules: ScheduleEntry[];
  isOnApprovedLeave: boolean;
  isHoliday: boolean;
  now?: Date;
}): ComputedAttendanceRecord | null {
  const now = input.now ?? new Date();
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

  const punches = normalizeDayPunches(input.rawPunches);

  // No punches on this day
  if (punches.length === 0) {
    if (input.isHoliday) {
      return emptyRecord(input.userId, input.dateKey, dateUtc, AttendanceStatus.HOLIDAY);
    }
    if (input.isOnApprovedLeave) {
      return emptyRecord(input.userId, input.dateKey, dateUtc, AttendanceStatus.ON_LEAVE);
    }
    if (schedule.isWorking && input.dateKey < todayKey) {
      return emptyRecord(input.userId, input.dateKey, dateUtc, AttendanceStatus.ABSENT);
    }
    return null;
  }

  const checkIn = new Date(punches[0].time);
  const lastPunch = punches[punches.length - 1];
  const checkOut =
    punches.length >= 2 || lastPunch.direction === 'OUT'
      ? new Date(lastPunch.time)
      : null;

  const { sessions, workedMinutes, breakMinutes, isCurrentlyIn } = buildSessions(
    punches,
    isToday,
    now,
  );

  const shiftStartMins = parseHm(schedule.startTime);
  const shiftEndMins = parseHm(schedule.endTime);
  const checkInMins = toColomboMinutes(checkIn);
  const checkOutMins = checkOut ? toColomboMinutes(checkOut) : null;

  const isOffDayPunch = !schedule.isWorking || input.isHoliday;
  const lateMinutes =
    !isOffDayPunch && checkInMins > shiftStartMins
      ? checkInMins - shiftStartMins
      : 0;
  const earlyLeaveMinutes =
    !isOffDayPunch && checkOutMins !== null && checkOutMins < shiftEndMins
      ? shiftEndMins - checkOutMins
      : 0;

  // OT credited in 30-min (0.5h) cycles after shift end (or full worked hours on off-day)
  let otHours = 0;
  if (isOffDayPunch) {
    otHours = Math.floor(workedMinutes / OT_CYCLE_MINUTES) * 0.5;
  } else if (checkOutMins !== null && checkOutMins > shiftEndMins) {
    otHours =
      Math.floor((checkOutMins - shiftEndMins) / OT_CYCLE_MINUTES) * 0.5;
  }

  const status: AttendanceStatus =
    lateMinutes > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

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
    punches,
    sessions,
    intermediateCount,
    workedMinutes,
    breakMinutes,
    isCurrentlyIn,
  };
}

function emptyRecord(
  userId: string,
  dateKey: string,
  date: Date,
  status: AttendanceStatus,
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
    punches: [],
    sessions: [],
    intermediateCount: 0,
    workedMinutes: 0,
    breakMinutes: 0,
    isCurrentlyIn: false,
  };
}
