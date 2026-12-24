import { EmploymentStatus } from '@prisma/client';

export const HR_MANAGER_EMAIL = 'sheran@scot.lk';
export const HR_ADMIN_EMAIL = 'hr@scot.lk';
export const BOARDROOM_NAME = 'Boardroom';
export const WITHDRAWAL_WORKING_DAYS = 10;
export const NOTICE_CALENDAR_MONTHS = 1;
export const HANDOVER_LAST_HOUR = 16;
export const MEETING_DURATION_MINUTES = 60;
export const RESIGN_AFTER_HANDOVER_MS = 60 * 60 * 1000;

export const INACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

export function colomboDateKey(value: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

export function colomboWeekday(dateKey: string): number {
  const utc = new Date(`${dateKey}T12:00:00+05:30`);
  const day = utc.getUTCDay();
  return day === 0 ? 7 : day;
}

export function addCalendarDays(dateKey: string, days: number): string {
  const utc = new Date(`${dateKey}T12:00:00+05:30`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return colomboDateKey(utc);
}

export function addCalendarMonths(dateKey: string, months: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function dateOnlyUtc(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

export function colomboDateTime(dateKey: string, time: string): Date {
  return new Date(`${dateKey}T${time}:00+05:30`);
}

export function resignedAtAfterLastWorkingDay(
  lastWorkingDay: Date | string,
): Date {
  const key =
    typeof lastWorkingDay === 'string'
      ? lastWorkingDay.slice(0, 10)
      : colomboDateKey(lastWorkingDay);
  return colomboDateTime(addCalendarDays(key, 1), '01:00');
}

export function serviceDurationParts(
  joinedAt: Date,
  asOf: Date = new Date(),
): { years: number; months: number; days: number } {
  const startKey = colomboDateKey(joinedAt);
  const endKey = colomboDateKey(asOf);
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;
  if (days < 0) {
    months -= 1;
    const prevMonthLast = new Date(Date.UTC(ey, em - 1, 0)).getUTCDate();
    days += prevMonthLast;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days),
  };
}

export function hasCompletedOneYear(
  joinedAt: Date | null | undefined,
  asOf = new Date(),
) {
  if (!joinedAt) return false;
  return serviceDurationParts(joinedAt, asOf).years >= 1;
}

export function earliestLastWorkingDay(submittedAt: Date = new Date()): string {
  return addCalendarMonths(colomboDateKey(submittedAt), NOTICE_CALENDAR_MONTHS);
}

export function isHandoverTimeAllowed(time: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes !== 0 && minutes !== 30) return false;
  if (hours < 9) return false;
  if (hours > HANDOVER_LAST_HOUR) return false;
  if (hours === HANDOVER_LAST_HOUR && minutes > 0) return false;
  return true;
}

export function handoverSlots(): string[] {
  const slots: string[] = [];
  for (let hour = 9; hour <= HANDOVER_LAST_HOUR; hour += 1) {
    slots.push(`${String(hour).padStart(2, '0')}:00`);
    if (hour < HANDOVER_LAST_HOUR) {
      slots.push(`${String(hour).padStart(2, '0')}:30`);
    }
  }
  return slots;
}

export function isWorkingDay(
  dateKey: string,
  offDays: number[],
  holidayKeys: Set<string>,
): boolean {
  if (holidayKeys.has(dateKey)) return false;
  const weekday = colomboWeekday(dateKey);
  if (offDays.includes(weekday)) return false;
  return true;
}

export function addWorkingDays(
  startKey: string,
  workingDays: number,
  offDays: number[],
  holidayKeys: Set<string>,
): string {
  let cursor = startKey;
  let counted = 0;
  while (counted < workingDays) {
    cursor = addCalendarDays(cursor, 1);
    if (isWorkingDay(cursor, offDays, holidayKeys)) counted += 1;
  }
  return cursor;
}

export function remainingWorkingDays(
  fromKey: string,
  untilKey: string,
  offDays: number[],
  holidayKeys: Set<string>,
): number {
  if (fromKey > untilKey) return 0;
  let cursor = fromKey;
  let count = 0;
  while (cursor <= untilKey) {
    if (isWorkingDay(cursor, offDays, holidayKeys)) count += 1;
    cursor = addCalendarDays(cursor, 1);
  }
  return count;
}

export function progressPercent(input: {
  status: string;
  workHandoverStatus: string;
  adminHandoverStatus: string;
  itHandoverStatus: string;
}): number {
  if (input.status === 'WITHDRAWN') return 0;
  if (input.status === 'RESIGNED' || input.status === 'COMPLETED') return 100;
  let value = 10;
  if (input.status === 'CONFIRMED' || input.status === 'WITHDRAWAL_OPEN') {
    value = input.status === 'CONFIRMED' ? 20 : 10;
  }
  if (input.workHandoverStatus === 'INITIATED') value = Math.max(value, 35);
  if (input.workHandoverStatus === 'COMPLETED') value = Math.max(value, 50);
  if (input.adminHandoverStatus === 'COMPLETED') value = Math.max(value, 70);
  if (input.itHandoverStatus === 'COMPLETED') value = Math.max(value, 90);
  if (
    input.workHandoverStatus === 'COMPLETED' &&
    input.adminHandoverStatus === 'COMPLETED' &&
    input.itHandoverStatus === 'COMPLETED'
  ) {
    value = 100;
  }
  return value;
}
