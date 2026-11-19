import { BadRequestException } from '@nestjs/common';

export const COLOMBO_TIME_ZONE = 'Asia/Colombo';
export const MIN_LEAD_DAYS = 2;
export const FRIDAY_FREEZE_HOUR = 14;
export const FRIDAY_FREEZE_MINUTE = 30;
export const MAX_RECURRENCE_COUNT = 12;
export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const CLASSROOM_FACILITIES = [
  'GENERATOR',
  'EXTENSION_CORD',
  'MONITOR',
  'PROJECTOR',
  'LAPTOP',
  'OTHER',
] as const;

export type ClassroomFacilityKey = (typeof CLASSROOM_FACILITIES)[number];

export function parseDateOnly(value: string, field = 'date'): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    throw new BadRequestException(`Invalid ${field}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException(`Invalid ${field}`);
  }
  return date;
}

export function formatDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

export function colomboParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const weekday = get('weekday'); // Mon, Tue, ...
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  return { weekday, hour, minute, today: todayInColombo(now) };
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days,
    ),
  );
}

export function utcWeekday(date: Date): number {
  // 0=Sun … 6=Sat (UTC calendar date)
  return date.getUTCDay();
}

/** Minimum bookable date = today (Colombo) + 2 calendar days. */
export function earliestBookableDate(now = new Date()): Date {
  return addUtcDays(todayInColombo(now), MIN_LEAD_DAYS);
}

/**
 * Friday 14:30 Asia/Colombo freeze: blocks Saturday & Sunday of that weekend.
 * Active only on Friday at/after 14:30 Colombo.
 */
export function frozenWeekendDates(now = new Date()): Date[] {
  const { weekday, hour, minute, today } = colomboParts(now);
  const afterFreeze =
    hour > FRIDAY_FREEZE_HOUR ||
    (hour === FRIDAY_FREEZE_HOUR && minute >= FRIDAY_FREEZE_MINUTE);

  if (weekday === 'Fri' && afterFreeze) {
    return [addUtcDays(today, 1), addUtcDays(today, 2)];
  }
  return [];
}

export function isDateFrozen(date: Date, now = new Date()): boolean {
  const frozen = frozenWeekendDates(now);
  const key = formatDateOnly(date);
  return frozen.some((d) => formatDateOnly(d) === key);
}

export function parseTimeToMinutes(value: string, field = 'time'): number {
  if (!TIME_RE.test(value)) {
    throw new BadRequestException(`Invalid ${field}. Use HH:mm (24h).`);
  }
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function assertTimeRange(startTime: string, endTime: string) {
  const start = parseTimeToMinutes(startTime, 'startTime');
  const end = parseTimeToMinutes(endTime, 'endTime');
  if (end <= start) {
    throw new BadRequestException('End time must be after start time.');
  }
  return { start, end };
}

/** True if [aStart,aEnd) overlaps [bStart,bEnd). */
export function timesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function expandRecurrenceDates(
  startDate: Date,
  freq: 'NONE' | 'DAILY' | 'WEEKLY',
  count: number,
): Date[] {
  const n = Math.max(1, Math.min(MAX_RECURRENCE_COUNT, count));
  if (freq === 'NONE') return [startDate];
  const step = freq === 'DAILY' ? 1 : 7;
  const dates: Date[] = [];
  for (let i = 0; i < n; i++) {
    dates.push(addUtcDays(startDate, i * step));
  }
  return dates;
}

export function assertFacilities(
  facilities: string[],
  facilitiesOther?: string | null,
  generatorReason?: string | null,
) {
  for (const f of facilities) {
    if (!CLASSROOM_FACILITIES.includes(f as ClassroomFacilityKey)) {
      throw new BadRequestException(`Unknown facility: ${f}`);
    }
  }
  if (facilities.includes('OTHER')) {
    const other = facilitiesOther?.trim() ?? '';
    if (other.length < 2) {
      throw new BadRequestException(
        'Please describe the Other facility (at least 2 characters).',
      );
    }
  }
  if (facilities.includes('GENERATOR')) {
    const reason = generatorReason?.trim() ?? '';
    if (reason.length < 3) {
      throw new BadRequestException(
        'A generator reason is required (at least 3 characters).',
      );
    }
  }
}
