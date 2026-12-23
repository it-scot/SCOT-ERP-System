import {
  HalfDayPeriod,
  LeaveType,
  ShortLeaveDuration,
  StaffType,
} from '@prisma/client';
import { isStatutoryHoliday, utcDateOnly } from '../hr/holidays';
import { isWeeklyHoliday, jsDayToScheduleDay } from '../hr/work-schedule.util';

/** Standard campus working day length (08:00–17:00 or 08:30–17:30). */
export const HOURS_PER_DAY = 9;
export const HALF_DAY_HOURS = 4.5;
export const MAX_SHORT_LEAVE_HOURS_PER_DAY = 1.5;
export const MAX_CONSECUTIVE_CALENDAR_DAYS = 10;
export const ANNUAL_MAX_APPLICATIONS_PER_YEAR = 3;
export const ADVANCE_NOTICE_DAYS = 30;
export const COLOMBO_TIME_ZONE = 'Asia/Colombo';

export const SHORT_LEAVE_HOURS: Record<ShortLeaveDuration, number> = {
  MIN_30: 0.5,
  HOUR_1: 1,
  HOUR_1_5: 1.5,
};

export const ACTIVE_LEAVE_STATUSES = [
  'PENDING_SUPERVISOR',
  'PENDING_HOD',
  'PENDING_HR',
  'APPROVED',
] as const;

export type WorkDayFlag = {
  dayOfWeek: number;
  isWorking: boolean;
};

export type ShiftWindow = {
  startTime: string;
  endTime: string;
  breakTime: string;
};

export function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function hoursToDays(hours: number): number {
  return round4(hours / HOURS_PER_DAY);
}

export function parseDateOnly(value: string, field = 'date'): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid ${field}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = utcDateOnly(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid ${field}`);
  }
  return date;
}

export function todayInColombo(now = new Date()): Date {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parseDateOnly(formatted, 'today');
}

export function addUtcDays(date: Date, days: number): Date {
  return utcDateOnly(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + days,
  );
}

export function calendarDaysInclusive(start: Date, end: Date): number {
  const ms = 86_400_000;
  return Math.floor((end.getTime() - start.getTime()) / ms) + 1;
}

export function datesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return (
    aStart.getTime() <= bEnd.getTime() && aEnd.getTime() >= bStart.getTime()
  );
}

export function isSameUtcDate(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export function eachUtcDate(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  let cursor = utcDateOnly(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
  );
  const last = utcDateOnly(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  while (cursor.getTime() <= last.getTime()) {
    days.push(cursor);
    cursor = addUtcDays(cursor, 1);
  }
  return days;
}

export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWorkingDate(
  date: Date,
  staffType: StaffType,
  schedules: WorkDayFlag[],
  managedHolidayKeys?: ReadonlySet<string>,
): boolean {
  const dayOfWeek = jsDayToScheduleDay(date.getUTCDay());
  const scheduled = schedules.find((row) => row.dayOfWeek === dayOfWeek);
  const working = scheduled
    ? scheduled.isWorking
    : !isWeeklyHoliday(staffType, dayOfWeek);
  if (!working) {
    return false;
  }
  if (managedHolidayKeys?.has(utcDateKey(date))) {
    return false;
  }
  return !isStatutoryHoliday(date);
}

/** Parse HH:mm to minutes from midnight. */
export function parseHhMm(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatHhMm(totalMinutes: number): string {
  const normalized =
    ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function addHoursToHhMm(start: string, hours: number): string | null {
  const startMins = parseHhMm(start);
  if (startMins == null) return null;
  return formatHhMm(startMins + hours * 60);
}

/**
 * Resolve shift window + lunch break.
 * 08:00–17:00 → break 12:30; 08:30–17:30 → break 13:00.
 */
export function resolveShiftWindow(
  shift?: {
    startTime?: string | null;
    endTime?: string | null;
  } | null,
): ShiftWindow {
  const startTime = shift?.startTime?.trim() || '08:00';
  const endTime = shift?.endTime?.trim() || '17:00';
  const startMins = parseHhMm(startTime) ?? 8 * 60;
  const breakTime = startMins >= 8 * 60 + 30 ? '13:00' : '12:30';
  return { startTime, endTime, breakTime };
}

export function halfDayTimeWindow(
  period: HalfDayPeriod,
  shift?: { startTime?: string | null; endTime?: string | null } | null,
): { startTime: string; endTime: string } {
  const window = resolveShiftWindow(shift);
  if (period === HalfDayPeriod.MORNING) {
    return { startTime: window.startTime, endTime: window.breakTime };
  }
  return { startTime: window.breakTime, endTime: window.endTime };
}

/** True when the leave is a short (partial-hour) absence, not half/full day. */
export function isShortDurationLeave(
  type: LeaveType,
  shortLeaveDuration: ShortLeaveDuration | null | undefined,
  isHalfDay: boolean,
): boolean {
  if (isHalfDay || type === LeaveType.HALF_DAY) return false;
  if (!shortLeaveDuration) return false;
  return type === LeaveType.SHORT_LEAVE || type === LeaveType.CASUAL;
}

export function occupiesFullDay(
  type: LeaveType,
  isHalfDay: boolean,
  shortLeaveDuration?: ShortLeaveDuration | null,
): boolean {
  if (isShortDurationLeave(type, shortLeaveDuration, isHalfDay)) return false;
  return true;
}

export function billedHoursForRequest(input: {
  type: LeaveType;
  startDate: Date;
  endDate: Date;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  staffType: StaffType;
  schedules: WorkDayFlag[];
  managedHolidayKeys?: ReadonlySet<string>;
}): number {
  if (
    isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay)
  ) {
    if (!input.shortLeaveDuration) return 0;
    if (
      !isWorkingDate(
        input.startDate,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      return 0;
    }
    return SHORT_LEAVE_HOURS[input.shortLeaveDuration];
  }

  if (input.type === LeaveType.HALF_DAY || input.isHalfDay) {
    if (
      !isWorkingDate(
        input.startDate,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      return 0;
    }
    return HALF_DAY_HOURS;
  }

  let hours = 0;
  for (const day of eachUtcDate(input.startDate, input.endDate)) {
    if (
      isWorkingDate(
        day,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      hours += HOURS_PER_DAY;
    }
  }
  return hours;
}

export function billedHoursByYear(input: {
  type: LeaveType;
  startDate: Date;
  endDate: Date;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  staffType: StaffType;
  schedules: WorkDayFlag[];
  managedHolidayKeys?: ReadonlySet<string>;
}): Map<number, number> {
  const byYear = new Map<number, number>();

  if (
    isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay)
  ) {
    const hours = billedHoursForRequest(input);
    if (hours > 0) {
      byYear.set(input.startDate.getUTCFullYear(), hours);
    }
    return byYear;
  }

  if (input.type === LeaveType.HALF_DAY || input.isHalfDay) {
    if (
      isWorkingDate(
        input.startDate,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      byYear.set(input.startDate.getUTCFullYear(), HALF_DAY_HOURS);
    }
    return byYear;
  }

  for (const day of eachUtcDate(input.startDate, input.endDate)) {
    if (
      !isWorkingDate(
        day,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      continue;
    }
    const year = day.getUTCFullYear();
    byYear.set(year, (byYear.get(year) ?? 0) + HOURS_PER_DAY);
  }
  return byYear;
}

export function balanceBucket(type: LeaveType): LeaveType {
  if (type === LeaveType.SHORT_LEAVE || type === LeaveType.HALF_DAY) {
    return LeaveType.CASUAL;
  }
  return type;
}

/** Validate short-leave window stays inside the shift and does not cross lunch. */
export function assertShortLeaveTimes(input: {
  startTime: string;
  endTime: string;
  durationHours: number;
  shift?: { startTime?: string | null; endTime?: string | null } | null;
}): string | null {
  const window = resolveShiftWindow(input.shift);
  const start = parseHhMm(input.startTime);
  const end = parseHhMm(input.endTime);
  const shiftStart = parseHhMm(window.startTime);
  const shiftEnd = parseHhMm(window.endTime);
  const breakMins = parseHhMm(window.breakTime);
  if (
    start == null ||
    end == null ||
    shiftStart == null ||
    shiftEnd == null ||
    breakMins == null
  ) {
    return 'Start and end times must be valid HH:mm values';
  }
  const expectedEnd = start + input.durationHours * 60;
  if (Math.abs(end - expectedEnd) > 1e-6) {
    return 'End time must match start time plus the selected duration';
  }
  if (start < shiftStart || end > shiftEnd) {
    return `Leave must fall within your shift (${window.startTime}–${window.endTime})`;
  }
  if (start < breakMins && end > breakMins) {
    return `Short leave cannot cross the lunch break (${window.breakTime})`;
  }
  return null;
}

export function assertHalfDayTimes(input: {
  period: HalfDayPeriod;
  startTime: string;
  endTime: string;
  shift?: { startTime?: string | null; endTime?: string | null } | null;
}): string | null {
  const expected = halfDayTimeWindow(input.period, input.shift);
  if (
    input.startTime !== expected.startTime ||
    input.endTime !== expected.endTime
  ) {
    return `Half day (${input.period === HalfDayPeriod.MORNING ? 'Morning' : 'Afternoon'}) must be ${expected.startTime}–${expected.endTime}`;
  }
  return null;
}
