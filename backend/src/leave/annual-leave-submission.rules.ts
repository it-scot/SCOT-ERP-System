import { AnnualLeaveSubmissionStatus, StaffType } from '@prisma/client';
import { isStatutoryHoliday, utcDateOnly } from '../hr/holidays';
import {
  annualEntitlement,
  calendarServiceYear,
} from '../hr/leave-entitlement';
import {
  MAX_CONSECUTIVE_CALENDAR_DAYS,
  WorkDayFlag,
  isWorkingDate,
  parseDateOnly,
  utcDateKey,
} from './leave-rules';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Default submission deadline: end of 2nd week of December in `targetYear - 1` (Dec 14). */
export function defaultAnnualSubmissionDeadline(targetYear: number): string {
  return `${targetYear - 1}-12-14`;
}

export type AnnualEntitlementBasis = {
  entitledDays: number;
  serviceYear: number | null;
  joiningQuarter: 1 | 2 | 3 | 4 | null;
  joinedDate: string | null;
  summary: string;
};

/** Describe how an employee's annual leave entitlement for `targetYear` is derived from joining date. */
export function describeAnnualEntitlement(
  joinedAt: Date | null | undefined,
  targetYear: number,
): AnnualEntitlementBasis {
  if (!joinedAt) {
    return {
      entitledDays: 0,
      serviceYear: null,
      joiningQuarter: null,
      joinedDate: null,
      summary: 'Joining date not set — 0 days entitled',
    };
  }
  const entitledDays = annualEntitlement(joinedAt, targetYear);
  const serviceYear = calendarServiceYear(joinedAt, targetYear);
  const month = joinedAt.getUTCMonth(); // 0..11 (UTC matches stored @db.Date)
  const joiningQuarter = (Math.floor(month / 3) + 1) as 1 | 2 | 3 | 4;
  const joinedYear = joinedAt.getUTCFullYear();
  const joinedDate = utcDateKey(joinedAt);
  const qRanges: Record<1 | 2 | 3 | 4, string> = {
    1: 'Jan–Mar',
    2: 'Apr–Jun',
    3: 'Jul–Sep',
    4: 'Oct–Dec',
  };

  if (serviceYear <= 1) {
    return {
      entitledDays,
      serviceYear,
      joiningQuarter,
      joinedDate,
      summary: `Joined Q${joiningQuarter} ${joinedYear} (${qRanges[joiningQuarter]}) · 1st year → 0 days (eligible next year)`,
    };
  }
  if (serviceYear === 2) {
    return {
      entitledDays,
      serviceYear,
      joiningQuarter,
      joinedDate,
      summary: `Joined Q${joiningQuarter} ${joinedYear} (${qRanges[joiningQuarter]}) · 2nd year → ${entitledDays} days`,
    };
  }
  return {
    entitledDays,
    serviceYear,
    joiningQuarter,
    joinedDate,
    summary: `Service year ${serviceYear} (2+ years since ${joinedYear}) → 14 days`,
  };
}

/** Subtract exactly 1 calendar month from a YYYY-MM-DD date, clamping to the previous month's last day. */
export function subtractOneCalendarMonth(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const prevMonthIndex = m - 2; // 0-based; -1 wraps to Dec of y-1
  const targetYear = prevMonthIndex < 0 ? y - 1 : y;
  const targetMonthZero = (prevMonthIndex + 12) % 12;
  const lastDayOfTarget = new Date(
    Date.UTC(targetYear, targetMonthZero + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTarget);
  return `${targetYear}-${String(targetMonthZero + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export type AnnualLeaveQuarterStatus =
  'UPCOMING' | 'ACTION_REQUIRED' | 'CONFIRMED' | 'CHANGE_PENDING' | 'COMPLETED';

export type AnnualLeaveQuarterBlock = {
  quarterIndex: number;
  label: string;
  month: number;
  monthName: string;
  startDate: string;
  endDate: string;
  dates: string[];
  workingDays: number;
  reminderDate: string;
  reminderKey: string;
  status: AnnualLeaveQuarterStatus;
  isReminderDue: boolean;
  canRequestChange: boolean;
};

/**
 * Group an employee's approved annual leave dates into chronological planned
 * blocks ("Quarter 1 – July", "Quarter 2 – September", "Quarter 3 – December").
 * Dates are grouped into the same block when no working day lies strictly between them.
 */
export function computeAnnualLeaveQuarters(input: {
  targetYear: number;
  dates: string[];
  staffType: StaffType;
  schedules: WorkDayFlag[];
  managedHolidayKeys?: ReadonlySet<string>;
  todayKey: string;
  confirmedAnnualDateSet?: ReadonlySet<string>;
  changeCount: number;
  pendingChangeQuarter?: number | null;
  pendingChangeStatus?: AnnualLeaveSubmissionStatus | null;
}): AnnualLeaveQuarterBlock[] {
  const sorted = [...new Set(input.dates)].sort();
  if (sorted.length === 0) return [];

  const isWorking = (d: Date) =>
    isWorkingDate(
      d,
      input.staffType,
      input.schedules,
      input.managedHolidayKeys,
    );

  const groups: string[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = parseDateOnly(sorted[i - 1], 'date');
    const curr = parseDateOnly(sorted[i], 'date');
    const diff = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    let hasWorkingGap = false;
    if (diff > 1) {
      const cursor = new Date(prev.getTime() + 86_400_000);
      while (cursor.getTime() < curr.getTime()) {
        if (isWorking(cursor)) {
          hasWorkingGap = true;
          break;
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
    if (!hasWorkingGap) {
      groups[groups.length - 1].push(sorted[i]);
    } else {
      groups.push([sorted[i]]);
    }
  }

  return groups.map((groupDates, idx) => {
    const quarterIndex = idx + 1;
    const startDate = groupDates[0];
    const endDate = groupDates[groupDates.length - 1];
    const startMonth = Number(startDate.slice(5, 7));
    const endMonth = Number(endDate.slice(5, 7));
    const monthName = MONTH_NAMES[startMonth - 1] ?? `Month ${startMonth}`;
    const endMonthName = MONTH_NAMES[endMonth - 1] ?? monthName;
    const label =
      startMonth === endMonth
        ? `Quarter ${quarterIndex} – ${monthName}`
        : `Quarter ${quarterIndex} – ${monthName.slice(0, 3)}–${endMonthName.slice(0, 3)}`;

    const workingDays = groupDates.filter((iso) =>
      isWorking(parseDateOnly(iso, 'date')),
    ).length;
    const reminderDate = subtractOneCalendarMonth(startDate);
    // Stable key independent of quarter re-indexing when another quarter shifts earlier
    const reminderKey = `${input.targetYear}-${startDate}`;

    const confirmedMatches = input.confirmedAnnualDateSet
      ? groupDates.filter((d) => input.confirmedAnnualDateSet!.has(d)).length
      : 0;
    const hasAnyConfirmedDate = confirmedMatches > 0;
    const isConfirmed =
      groupDates.length > 0 && confirmedMatches >= groupDates.length;
    const isCompleted = input.todayKey > endDate;
    const isChangePending =
      input.pendingChangeStatus === AnnualLeaveSubmissionStatus.PENDING &&
      input.pendingChangeQuarter === quarterIndex;
    const isReminderDue =
      !isCompleted &&
      !isConfirmed &&
      !isChangePending &&
      input.todayKey >= reminderDate &&
      input.todayKey < startDate;

    let status: AnnualLeaveQuarterStatus = 'UPCOMING';
    if (isCompleted) status = 'COMPLETED';
    else if (isConfirmed) status = 'CONFIRMED';
    else if (isChangePending) status = 'CHANGE_PENDING';
    else if (isReminderDue) status = 'ACTION_REQUIRED';

    const hasAnyPendingChange =
      input.pendingChangeStatus === AnnualLeaveSubmissionStatus.PENDING;
    const canRequestChange =
      !isCompleted &&
      !hasAnyConfirmedDate &&
      !hasAnyPendingChange &&
      input.changeCount < 1 &&
      input.todayKey < startDate;

    return {
      quarterIndex,
      label,
      month: startMonth,
      monthName,
      startDate,
      endDate,
      dates: groupDates,
      workingDays,
      reminderDate,
      reminderKey,
      status,
      isReminderDue,
      canRequestChange,
    };
  });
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
 * - No HR non-leave months or non-leave dates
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
  blockedMonths?: readonly number[];
  blockedDates?: readonly string[];
}): ValidateAnnualDatesResult {
  if (!Array.isArray(input.dates) || input.dates.length === 0) {
    return { ok: false, error: 'Select at least one annual leave date' };
  }

  const blockedMonthSet = new Set(input.blockedMonths ?? []);
  const blockedDateSet = new Set(input.blockedDates ?? []);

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
    const key = utcDateKey(parsed);
    const monthNum = parsed.getUTCMonth() + 1;
    if (blockedMonthSet.has(monthNum)) {
      const mName = MONTH_NAMES[monthNum - 1] ?? `Month ${monthNum}`;
      return {
        ok: false,
        error: `${mName} is marked by HR as a non-leave period and cannot be selected`,
      };
    }
    if (blockedDateSet.has(key)) {
      return {
        ok: false,
        error: `${key} is marked by HR as a non-leave date and cannot be selected`,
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
        error: `${key} is a holiday or non-working day and cannot be selected`,
      };
    }
    unique.add(key);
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

export type ValidateQuarterChangeResult =
  | {
      ok: true;
      newDates: string[];
      combinedDates: string[];
      maxConsecutive: number;
    }
  | { ok: false; error: string };

/**
 * Validate a one-time replacement of a single planned annual leave quarter:
 * - Only replaces `oldQuarterDates`; keeps all `otherQuarterDates` locked
 * - Blocks past months (< `minAllowedMonth`) and past/current dates (`<= todayKey`)
 * - Blocks HR non-leave months/dates, holidays, and weekly off-days
 * - Enforces combined total <= `entitledDays` and <= 10 consecutive calendar days
 */
export function validateQuarterChangeDates(input: {
  targetYear: number;
  oldQuarterDates: string[];
  allApprovedDates: string[];
  newDates: string[];
  entitledDays: number;
  staffType: StaffType;
  schedules: WorkDayFlag[];
  managedHolidayKeys?: ReadonlySet<string>;
  blockedMonths?: readonly number[];
  blockedDates?: readonly string[];
  todayKey: string;
  minAllowedMonth: number;
}): ValidateQuarterChangeResult {
  if (!Array.isArray(input.newDates) || input.newDates.length === 0) {
    return { ok: false, error: 'Select at least one replacement date' };
  }

  const oldSet = new Set(input.oldQuarterDates);
  const otherDates = input.allApprovedDates.filter((d) => !oldSet.has(d));
  const otherSet = new Set(otherDates);

  const blockedMonthSet = new Set(input.blockedMonths ?? []);
  const blockedDateSet = new Set(input.blockedDates ?? []);

  const cleanedNew = new Set<string>();
  for (const raw of input.newDates) {
    let parsed: Date;
    try {
      parsed = parseDateOnly(raw, 'date');
    } catch {
      return { ok: false, error: `Invalid date: ${raw}` };
    }
    if (parsed.getUTCFullYear() !== input.targetYear) {
      return {
        ok: false,
        error: `Replacement dates must be within ${input.targetYear}`,
      };
    }
    const key = utcDateKey(parsed);
    const monthNum = parsed.getUTCMonth() + 1;
    if (monthNum < input.minAllowedMonth) {
      return {
        ok: false,
        error: `Previous months are disabled — select dates from ${MONTH_NAMES[input.minAllowedMonth - 1]} ${input.targetYear} onward`,
      };
    }
    if (key <= input.todayKey) {
      return {
        ok: false,
        error: `${key} has already passed and cannot be selected`,
      };
    }
    if (otherSet.has(key)) {
      return {
        ok: false,
        error: `${key} is already scheduled in another annual leave quarter`,
      };
    }
    if (blockedMonthSet.has(monthNum)) {
      const mName = MONTH_NAMES[monthNum - 1] ?? `Month ${monthNum}`;
      return {
        ok: false,
        error: `${mName} is marked by HR as a non-leave period`,
      };
    }
    if (blockedDateSet.has(key)) {
      return {
        ok: false,
        error: `${key} is marked by HR as a non-leave date`,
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
        error: `${key} is a holiday or non-working day and cannot be selected`,
      };
    }
    cleanedNew.add(key);
  }

  const sortedNew = [...cleanedNew].sort();
  if (
    sortedNew.length === input.oldQuarterDates.length &&
    sortedNew.every((d, i) => d === [...input.oldQuarterDates].sort()[i])
  ) {
    return {
      ok: false,
      error: 'Select at least one different date to submit a change request',
    };
  }

  const combined = [...new Set([...otherDates, ...sortedNew])].sort();
  if (combined.length > input.entitledDays) {
    return {
      ok: false,
      error: `Total annual leave days (${combined.length}) exceed your ${input.targetYear} entitlement (${input.entitledDays} days)`,
    };
  }

  const maxRun = maxConsecutiveDates(combined, (d) =>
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

  return {
    ok: true,
    newDates: sortedNew,
    combinedDates: combined,
    maxConsecutive: maxRun,
  };
}
