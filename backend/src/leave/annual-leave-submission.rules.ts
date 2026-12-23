import { StaffType } from '@prisma/client';
import { isStatutoryHoliday, utcDateOnly } from '../hr/holidays';
import {
  MAX_CONSECUTIVE_CALENDAR_DAYS,
  WorkDayFlag,
  isWorkingDate,
  parseDateOnly,
  utcDateKey,
} from './leave-rules';

/** Default submission deadline: end of 2nd week of December in `targetYear - 1` (Dec 14). */
export function defaultAnnualSubmissionDeadline(targetYear: number): string {
  return `${targetYear - 1}-12-14`;
}

/**
 * Longest consecutive calendar-day span of a continuous leave block in a sorted unique YYYY-MM-DD array.
 * When `isWorking` is provided, each contiguous leave block (bridging intervening off-days/holidays)
 * is also expanded backwards and forwards across immediately adjacent off-days and holidays
 * (while never counting off-days or holidays toward leave entitlement deduction).
 */
export function maxConsecutiveDates(
  sortedDates: string[],
  isWorking?: (date: Date) => boolean,
): number {
  if (sortedDates.length === 0) return 0;

  const parsed = sortedDates.map((iso) => parseDateOnly(iso, 'date'));

  if (!isWorking) {
    let best = 1;
    let current = 1;
    for (let i = 1; i < parsed.length; i += 1) {
      const diffDays = Math.round(
        (parsed[i].getTime() - parsed[i - 1].getTime()) / 86_400_000,
      );
      if (diffDays === 1) {
        current += 1;
        if (current > best) best = current;
      } else if (diffDays > 1) {
        current = 1;
      }
    }
    return best;
  }

  // Group into contiguous leave blocks where no working day falls strictly between dates
  const blocks: Array<{ start: Date; end: Date }> = [
    { start: parsed[0], end: parsed[0] },
  ];

  for (let i = 1; i < parsed.length; i += 1) {
    const prev = parsed[i - 1];
    const curr = parsed[i];
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    let connected = diffDays <= 1;
    if (diffDays > 1) {
      let hasWorkingGap = false;
      const cursor = new Date(prev.getTime() + 86_400_000);
      while (cursor.getTime() < curr.getTime()) {
        if (isWorking(cursor)) {
          hasWorkingGap = true;
          break;
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      connected = !hasWorkingGap;
    }
    if (connected) {
      blocks[blocks.length - 1].end = curr;
    } else {
      blocks.push({ start: curr, end: curr });
    }
  }

  // Expand each block backwards and forwards over adjacent off-days & holidays
  let best = 0;
  for (const block of blocks) {
    let expandedStart = new Date(block.start.getTime());
    for (let steps = 0; steps < 30; steps += 1) {
      const prevDay = new Date(expandedStart.getTime() - 86_400_000);
      if (isWorking(prevDay)) break;
      expandedStart = prevDay;
    }

    let expandedEnd = new Date(block.end.getTime());
    for (let steps = 0; steps < 30; steps += 1) {
      const nextDay = new Date(expandedEnd.getTime() + 86_400_000);
      if (isWorking(nextDay)) break;
      expandedEnd = nextDay;
    }

    const span =
      Math.round(
        (expandedEnd.getTime() - expandedStart.getTime()) / 86_400_000,
      ) + 1;
    if (span > best) best = span;
  }

  return best;
}

/** Return all statutory holiday YYYY-MM-DD keys in a calendar year. */
export function statutoryHolidayKeysForYear(year: number): string[] {
  const keys: string[] = [];
  const cursor = utcDateOnly(year, 0, 1);
  const end = utcDateOnly(year, 11, 31);
  while (cursor.getTime() <= end.getTime()) {
    if (isStatutoryHoliday(cursor)) {
      keys.push(utcDateKey(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
}

export type ValidateAnnualDatesResult =
  | { ok: true; dates: string[]; maxConsecutive: number }
  | { ok: false; error: string };

/**
 * Validate an employee's selected annual leave dates for `targetYear`:
 * - At least 1 valid date in `targetYear`
 * - No weekly off-days, statutory holidays, or HR managed holidays
 * - Max 10 consecutive calendar days
 * - Total selected days cannot exceed `entitledDays`
 */
export function validateAnnualLeaveDates(input: {
  targetYear: number;
  dates: string[];
  entitledDays: number;
  staffType: StaffType;
  schedules: WorkDayFlag[];
  managedHolidayKeys?: ReadonlySet<string>;
}): ValidateAnnualDatesResult {
  if (!Array.isArray(input.dates) || input.dates.length === 0) {
    return { ok: false, error: 'Select at least one annual leave date' };
  }

  const unique = new Set<string>();
  for (const raw of input.dates) {
    if (typeof raw !== 'string') {
      return { ok: false, error: 'All dates must be valid YYYY-MM-DD strings' };
    }
    let parsed: Date;
    try {
      parsed = parseDateOnly(raw, 'date');
    } catch {
      return { ok: false, error: `Invalid date: ${raw}` };
    }
    if (parsed.getUTCFullYear() !== input.targetYear) {
      return {
        ok: false,
        error: `All selected dates must be in ${input.targetYear}`,
      };
    }
    if (
      !isWorkingDate(
        parsed,
        input.staffType,
        input.schedules,
        input.managedHolidayKeys,
      )
    ) {
      return {
        ok: false,
        error: `${utcDateKey(parsed)} is a holiday or non-working day and cannot be selected`,
      };
    }
    unique.add(utcDateKey(parsed));
  }

  const sorted = [...unique].sort();

  if (sorted.length > input.entitledDays) {
    return {
      ok: false,
      error: `Selected days (${sorted.length}) exceed your ${input.targetYear} annual leave entitlement (${input.entitledDays} days)`,
    };
  }

  const maxRun = maxConsecutiveDates(sorted, (d) =>
    isWorkingDate(
      d,
      input.staffType,
      input.schedules,
      input.managedHolidayKeys,
    ),
  );
  if (maxRun > MAX_CONSECUTIVE_CALENDAR_DAYS) {
    return {
      ok: false,
      error: `Annual leave cannot exceed ${MAX_CONSECUTIVE_CALENDAR_DAYS} consecutive days (longest selection: ${maxRun} days)`,
    };
  }

  return { ok: true, dates: sorted, maxConsecutive: maxRun };
}
