import {
  LeaveType,
  ShortLeaveDuration,
  StaffType,
} from '@prisma/client';
import { isStatutoryHoliday, utcDateOnly } from '../hr/holidays';
import { isWeeklyHoliday, jsDayToScheduleDay } from '../hr/work-schedule.util';

export const HOURS_PER_DAY = 8;
export const HALF_DAY_HOURS = 4;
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
  return aStart.getTime() <= bEnd.getTime() && aEnd.getTime() >= bStart.getTime();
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

export function isWorkingDate(
  date: Date,
  staffType: StaffType,
  schedules: WorkDayFlag[],
): boolean {
  const dayOfWeek = jsDayToScheduleDay(date.getUTCDay());
  const scheduled = schedules.find((row) => row.dayOfWeek === dayOfWeek);
  const working = scheduled ? scheduled.isWorking : !isWeeklyHoliday(staffType, dayOfWeek);
  if (!working) {
    return false;
  }
  return !isStatutoryHoliday(date);
}

export function billedHoursForRequest(input: {
  type: LeaveType;
  startDate: Date;
  endDate: Date;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  staffType: StaffType;
  schedules: WorkDayFlag[];
}): number {
  if (input.type === LeaveType.SHORT_LEAVE) {
    if (!input.shortLeaveDuration) {
      return 0;
    }
    return SHORT_LEAVE_HOURS[input.shortLeaveDuration];
  }

  if (input.type === LeaveType.HALF_DAY || input.isHalfDay) {
    return HALF_DAY_HOURS;
  }

  let hours = 0;
  for (const day of eachUtcDate(input.startDate, input.endDate)) {
    if (isWorkingDate(day, input.staffType, input.schedules)) {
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
}): Map<number, number> {
  const byYear = new Map<number, number>();

  if (input.type === LeaveType.SHORT_LEAVE) {
    const hours = billedHoursForRequest(input);
    byYear.set(input.startDate.getUTCFullYear(), hours);
    return byYear;
  }

  if (input.type === LeaveType.HALF_DAY || input.isHalfDay) {
    byYear.set(input.startDate.getUTCFullYear(), HALF_DAY_HOURS);
    return byYear;
  }

  for (const day of eachUtcDate(input.startDate, input.endDate)) {
    if (!isWorkingDate(day, input.staffType, input.schedules)) {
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

export function occupiesFullDay(type: LeaveType, isHalfDay: boolean): boolean {
  return type !== LeaveType.SHORT_LEAVE || isHalfDay;
}
