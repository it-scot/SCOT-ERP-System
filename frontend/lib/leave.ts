import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { isSriLankaHoliday } from "@/lib/sri-lanka-holidays";
import {
  formatStaffCardName,
  type Gender,
  type MaritalStatus,
  type StaffType,
  type UserDepartment,
  type WorkSchedule,
} from "@/lib/users";

export type LeaveType =
  | "ANNUAL"
  | "CASUAL"
  | "MATERNITY"
  | "PATERNITY"
  | "BEREAVEMENT"
  | "NO_PAY"
  | "COMP_OFF"
  | "SHORT_LEAVE"
  | "HALF_DAY";

export type LeaveStatus =
  | "PENDING_SUPERVISOR"
  | "PENDING_HOD"
  | "PENDING_HR"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export type ShortLeaveDuration = "MIN_30" | "HOUR_1" | "HOUR_1_5";
export type HalfDayPeriod = "MORNING" | "AFTERNOON";
/** Casual apply-form duration chips (maps onto shortLeaveDuration / isHalfDay / full day). */
export type CasualDurationOption =
  | "MIN_30"
  | "HOUR_1"
  | "HOUR_1_5"
  | "HALF_DAY"
  | "FULL_DAY";

export type LeaveBalance = {
  id: string;
  userId: string;
  year: number;
  leaveType: LeaveType;
  entitled: number;
  used: number;
  remaining: number;
  pending?: number;
};

export type LeaveUser = {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  employeeId: string | null;
  joinedAt: string | null;
  staffType: StaffType;
  role: string;
  department: UserDepartment | null;
};

export type LeaveBalancesResponse = {
  user: LeaveUser;
  year: number;
  balances: LeaveBalance[];
};

export type CompOffSnapshot = {
  id: string;
  userId: string;
  year: number;
  earnedDays: number;
  usedDays: number;
  pendingDays: number;
  remaining: number;
  notes: string | null;
};

export type MyLeaveBalancesResponse = LeaveBalancesResponse & {
  compOff: CompOffSnapshot;
};

export type LeaveOverviewRow = LeaveBalancesResponse;

export type LeaveRequestUser = {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  employeeId: string | null;
  email: string;
  gender: Gender | null;
  maritalStatus: MaritalStatus | null;
  staffType: StaffType;
  role: string;
  supervisorId?: string | null;
  department: UserDepartment | null;
};

export type LeaveApprover = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
} | null;

export type LeaveRequest = {
  id: string;
  userId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  durationHours: number;
  shortLeaveDuration: ShortLeaveDuration | null;
  isHalfDay: boolean;
  halfDayPeriod?: HalfDayPeriod | null;
  startTime?: string | null;
  endTime?: string | null;
  reason: string;
  attachmentUrl: string | null;
  hasAttachment?: boolean;
  status: LeaveStatus;
  hodApprovedAt: string | null;
  hodApprovedById: string | null;
  hrApprovedAt: string | null;
  hrApprovedById: string | null;
  rejectionReason: string | null;
  balanceDeducted: boolean;
  createdAt: string;
  updatedAt: string;
  billedDays: number;
  skipsHodApproval?: boolean;
  user?: LeaveRequestUser;
  hodApprovedBy?: LeaveApprover;
  hrApprovedBy?: LeaveApprover;
};

export type ApplyLeavePayload = {
  userId: string;
  type: LeaveType;
  startDate: string;
  endDate?: string;
  shortLeaveDuration?: ShortLeaveDuration;
  isHalfDay?: boolean;
  halfDayPeriod?: HalfDayPeriod;
  startTime?: string;
  endTime?: string;
  reason: string;
  attachmentUrl?: string;
};

export type LeaveShiftHours = {
  startTime?: string | null;
  endTime?: string | null;
};

/** Standard campus working day (08:00–17:00 or 08:30–17:30). */
export const HOURS_PER_DAY = 9;
export const HALF_DAY_HOURS = 4.5;
export const ADVANCE_NOTICE_DAYS = 30;
export const MAX_CONSECUTIVE_DAYS = 10;
export const ANNUAL_MAX_APPLICATIONS = 3;
export const MAX_SHORT_LEAVE_HOURS = 1.5;

export const SHORT_LEAVE_HOURS: Record<ShortLeaveDuration, number> = {
  MIN_30: 0.5,
  HOUR_1: 1,
  HOUR_1_5: 1.5,
};

export const SHORT_LEAVE_LABELS: Record<ShortLeaveDuration, string> = {
  MIN_30: "0.5 Hour",
  HOUR_1: "1 Hour",
  HOUR_1_5: "1.5 Hours",
};

export const SHORT_LEAVE_OPTIONS: ShortLeaveDuration[] = ["MIN_30", "HOUR_1", "HOUR_1_5"];

export const CASUAL_DURATION_OPTIONS: CasualDurationOption[] = [
  "MIN_30",
  "HOUR_1",
  "HOUR_1_5",
  "HALF_DAY",
  "FULL_DAY",
];

export const CASUAL_DURATION_LABELS: Record<CasualDurationOption, string> = {
  MIN_30: "0.5 Hour",
  HOUR_1: "1 Hour",
  HOUR_1_5: "1.5 Hours",
  HALF_DAY: "Half Day",
  FULL_DAY: "Full Day",
};

export const HALF_DAY_PERIOD_LABELS: Record<HalfDayPeriod, string> = {
  MORNING: "Morning",
  AFTERNOON: "Afternoon",
};

export const ACTIVE_LEAVE_STATUSES: LeaveStatus[] = [
  "PENDING_SUPERVISOR",
  "PENDING_HOD",
  "PENDING_HR",
  "APPROVED",
];
export const PENDING_LEAVE_STATUSES: LeaveStatus[] = [
  "PENDING_SUPERVISOR",
  "PENDING_HOD",
  "PENDING_HR",
];

/** Types offered in Apply Leave. Half day / short leave are Casual duration options. */
export const APPLY_LEAVE_TYPES: LeaveType[] = [
  "CASUAL",
  "ANNUAL",
  "BEREAVEMENT",
  "MATERNITY",
  "PATERNITY",
  "COMP_OFF",
  "NO_PAY",
];

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  ANNUAL: "Annual leave",
  CASUAL: "Casual leave",
  SHORT_LEAVE: "Short leave",
  HALF_DAY: "Half day",
  MATERNITY: "Maternity",
  PATERNITY: "Paternity",
  BEREAVEMENT: "Bereavement",
  NO_PAY: "No-pay",
  COMP_OFF: "Comp-off / Lieu",
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  PENDING_SUPERVISOR: "Pending Supervisor",
  PENDING_HOD: "Pending Supervisor",
  PENDING_HR: "Pending Supervisor",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

/** First + last name in leave lists (delegates to formatStaffCardName). */
export function formatLeaveStaffName(
  user?: {
    firstName?: string | null;
    lastName?: string | null;
    fullName?: string | null;
  } | null,
) {
  return formatStaffCardName(user ?? {});
}

export const PRIMARY_LEAVE_TYPES: LeaveType[] = ["ANNUAL", "CASUAL"];

export function pickBalance(balances: LeaveBalance[] | undefined, type: LeaveType) {
  return balances?.find((row) => row.leaveType === type);
}

export function remainingOf(balances: LeaveBalance[] | undefined, type: LeaveType) {
  return pickBalance(balances, type)?.remaining ?? 0;
}

export function fetchLeaveBalances(userId: string, year?: number) {
  return apiGet<LeaveBalancesResponse>("/leave/balances", {
    userId,
    year: year ? String(year) : undefined,
  });
}

export function fetchLeaveOverview(year?: number) {
  return apiGet<LeaveOverviewRow[]>("/leave/overview", {
    year: year ? String(year) : undefined,
  });
}

export function fetchMyLeaveBalances(userId: string, year?: number) {
  return apiGet<MyLeaveBalancesResponse>("/leaves/balances", {
    userId,
    year: year ? String(year) : undefined,
  });
}

export function fetchMyLeaveRequests(userId: string, year?: number) {
  return apiGet<LeaveRequest[]>("/leaves/my", {
    userId,
    year: year ? String(year) : undefined,
  });
}

export function fetchLeaveRequest(id: string, userId: string) {
  return apiGet<LeaveRequest>(`/leaves/${id}`, { userId });
}

export function applyLeave(payload: ApplyLeavePayload) {
  return apiPost<LeaveRequest>("/leaves", payload);
}

export function cancelLeaveRequest(id: string, userId: string) {
  return apiPatch<LeaveRequest>(`/leaves/${id}/cancel`, { userId });
}

export type PendingLeavesResponse = {
  items: LeaveRequest[];
  subordinateCount?: number;
};

export function fetchHodPendingLeaves(hodUserId: string) {
  return apiGet<PendingLeavesResponse>("/leaves/pending/hod", { hodUserId });
}

export function fetchHrPendingLeaves(
  actorUserId: string,
  filters?: { departmentId?: string; type?: LeaveType },
) {
  return apiGet<PendingLeavesResponse>("/leaves/pending/hr", {
    actorUserId,
    departmentId: filters?.departmentId,
    type: filters?.type,
  });
}

export function hodApproveLeave(id: string, actorUserId: string) {
  return apiPatch<LeaveRequest>(`/leaves/${id}/hod-approve`, { actorUserId });
}

export function hodRejectLeave(id: string, actorUserId: string, reason: string) {
  return apiPatch<LeaveRequest>(`/leaves/${id}/hod-reject`, { actorUserId, reason });
}

export function hrApproveLeave(id: string, actorUserId: string) {
  return apiPatch<LeaveRequest>(`/leaves/${id}/hr-approve`, { actorUserId });
}

export function hrRejectLeave(id: string, actorUserId: string, reason: string) {
  return apiPatch<LeaveRequest>(`/leaves/${id}/hr-reject`, { actorUserId, reason });
}

export function isoDate(value: Date = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
  return formatted;
}

export function addDaysIso(dateKey: string, days: number) {
  const date = parseLocalDate(dateKey);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function calendarDaysInclusive(start: string, end: string) {
  const from = parseLocalDate(start).getTime();
  const to = parseLocalDate(end).getTime();
  return Math.floor((to - from) / 86_400_000) + 1;
}

export function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && aEnd >= bStart;
}

export function formatLeaveDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatLeaveDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatLeaveDateRange(start: string, end: string) {
  const from = formatLeaveDate(start);
  const to = formatLeaveDate(end);
  return start.slice(0, 10) === end.slice(0, 10) ? from : `${from} → ${to}`;
}

export function formatLeaveDays(days: number) {
  const rounded = Math.round(days * 10_000) / 10_000;
  if (rounded === 1) return "1 day";
  return `${trimNumber(rounded)} days`;
}

export function daysToHoursMinutes(days: number) {
  const totalMinutes = Math.max(0, Math.round(days * HOURS_PER_DAY * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    hours,
    minutes,
    label: minutes ? `${hours}h ${minutes}m` : `${hours}h`,
  };
}

/**
 * Casual remaining as whole days + leftover hours (8h workday).
 * Examples: "7 days", "3 days 4h", "4h", "0 days".
 */
export function formatCasualBalance(days: number) {
  const totalMinutes = Math.max(0, Math.round(days * HOURS_PER_DAY * 60));
  const dayMinutes = HOURS_PER_DAY * 60;
  const wholeDays = Math.floor(totalMinutes / dayMinutes);
  const remMinutes = totalMinutes % dayMinutes;
  const remHours = Math.floor(remMinutes / 60);
  const remMins = remMinutes % 60;

  const dayPart =
    wholeDays <= 0 ? null : wholeDays === 1 ? "1 day" : `${wholeDays} days`;
  const hourPart =
    remHours <= 0 && remMins <= 0
      ? null
      : remMins > 0
        ? `${remHours}h ${remMins}m`
        : `${remHours}h`;

  if (dayPart && hourPart) return `${dayPart} ${hourPart}`;
  if (dayPart) return dayPart;
  if (hourPart) return hourPart;
  return "0 days";
}

export function formatLeaveDuration(
  row: Pick<
    LeaveRequest,
    | "type"
    | "shortLeaveDuration"
    | "isHalfDay"
    | "halfDayPeriod"
    | "startTime"
    | "endTime"
    | "billedDays"
    | "durationHours"
  >,
) {
  if (
    (row.type === "SHORT_LEAVE" || row.type === "CASUAL") &&
    row.shortLeaveDuration &&
    !row.isHalfDay
  ) {
    const label = SHORT_LEAVE_LABELS[row.shortLeaveDuration];
    if (row.startTime && row.endTime) return `${label} (${row.startTime}–${row.endTime})`;
    return label;
  }
  if (row.type === "HALF_DAY" || row.isHalfDay) {
    const period = row.halfDayPeriod ? HALF_DAY_PERIOD_LABELS[row.halfDayPeriod] : null;
    const time =
      row.startTime && row.endTime ? `${row.startTime}–${row.endTime}` : null;
    if (period && time) return `Half day · ${period} (${time})`;
    if (period) return `Half day · ${period}`;
    if (time) return `Half day (${time})`;
    return "Half day";
  }
  return formatLeaveDays(row.billedDays);
}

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

export function formatHhMm(totalMinutes: number) {
  const normalized = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function addHoursToHhMm(start: string, hours: number) {
  const startMins = parseHhMm(start);
  if (startMins == null) return null;
  return formatHhMm(startMins + hours * 60);
}

export function resolveShiftWindow(shift?: LeaveShiftHours | null) {
  const startTime = shift?.startTime?.trim() || "08:00";
  const endTime = shift?.endTime?.trim() || "17:00";
  const startMins = parseHhMm(startTime) ?? 8 * 60;
  const breakTime = startMins >= 8 * 60 + 30 ? "13:00" : "12:30";
  return { startTime, endTime, breakTime };
}

export function halfDayTimeWindow(period: HalfDayPeriod, shift?: LeaveShiftHours | null) {
  const window = resolveShiftWindow(shift);
  if (period === "MORNING") {
    return { startTime: window.startTime, endTime: window.breakTime };
  }
  return { startTime: window.breakTime, endTime: window.endTime };
}

/** Start-time choices for short leave that fit the duration inside the shift (no lunch cross). */
export function shortLeaveStartOptions(
  durationHours: number,
  shift?: LeaveShiftHours | null,
) {
  const window = resolveShiftWindow(shift);
  const shiftStart = parseHhMm(window.startTime);
  const shiftEnd = parseHhMm(window.endTime);
  const breakMins = parseHhMm(window.breakTime);
  if (shiftStart == null || shiftEnd == null || breakMins == null) return [];
  const durationMins = durationHours * 60;
  const options: string[] = [];
  for (let mins = shiftStart; mins + durationMins <= shiftEnd; mins += 30) {
    const end = mins + durationMins;
    if (mins < breakMins && end > breakMins) continue;
    options.push(formatHhMm(mins));
  }
  return options;
}

export function isShortDurationLeave(
  type: LeaveType,
  shortLeaveDuration: ShortLeaveDuration | null | undefined,
  isHalfDay: boolean,
) {
  if (isHalfDay || type === "HALF_DAY") return false;
  if (!shortLeaveDuration) return false;
  return type === "SHORT_LEAVE" || type === "CASUAL";
}

export function isPendingLeave(status: LeaveStatus) {
  return (
    status === "PENDING_SUPERVISOR" ||
    status === "PENDING_HOD" ||
    status === "PENDING_HR"
  );
}

/** @deprecated HOD-only approval; always false. */
export function leaveSkipsHod(
  _request?: Pick<LeaveRequest, "skipsHodApproval" | "hodApprovedAt" | "hodApprovedById" | "status" | "user">,
  _ownerRole?: string | null,
) {
  return false;
}

export function occupiesFullDay(
  type: LeaveType,
  isHalfDay: boolean,
  shortLeaveDuration?: ShortLeaveDuration | null,
) {
  if (isShortDurationLeave(type, shortLeaveDuration, isHalfDay)) return false;
  return true;
}

export function balanceBucket(type: LeaveType): LeaveType {
  if (type === "SHORT_LEAVE" || type === "HALF_DAY") return "CASUAL";
  return type;
}

export function estimateBilledDays(input: {
  type: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  schedules?: WorkSchedule[];
  managedHolidayKeys?: ReadonlySet<string>;
}) {
  if (isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay)) {
    if (!input.shortLeaveDuration) return 0;
    if (!isWorkingDate(input.startDate, input.schedules, input.managedHolidayKeys)) return 0;
    return SHORT_LEAVE_HOURS[input.shortLeaveDuration] / HOURS_PER_DAY;
  }
  if (input.type === "HALF_DAY" || input.isHalfDay) {
    if (!isWorkingDate(input.startDate, input.schedules, input.managedHolidayKeys)) return 0;
    return HALF_DAY_HOURS / HOURS_PER_DAY;
  }
  return countWorkingDays(
    input.startDate,
    input.endDate,
    input.schedules,
    input.managedHolidayKeys,
  );
}

export function countWorkingDays(
  start: string,
  end: string,
  schedules?: WorkSchedule[],
  managedHolidayKeys?: ReadonlySet<string>,
) {
  if (!start || !end || end < start) return 0;
  let count = 0;
  let cursor = start;
  while (cursor <= end) {
    if (isWorkingDate(cursor, schedules, managedHolidayKeys)) count += 1;
    cursor = addDaysIso(cursor, 1);
  }
  return count;
}

export type LeaveDateRangeSummary = {
  calendarDays: number;
  workingDays: number;
  nonWorkingDays: number;
  billedDays: number;
  deductionLabel: string;
};

/** Working / non-working day breakdown for apply-form date feedback. */
export function summarizeLeaveDateRange(input: {
  type: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  schedules?: WorkSchedule[];
  managedHolidayKeys?: ReadonlySet<string>;
}): LeaveDateRangeSummary | null {
  if (!input.startDate || !input.endDate || input.endDate < input.startDate) return null;

  const calendarDays = calendarDaysInclusive(input.startDate, input.endDate);
  const workingDays = countWorkingDays(
    input.startDate,
    input.endDate,
    input.schedules,
    input.managedHolidayKeys,
  );
  const nonWorkingDays = Math.max(0, calendarDays - workingDays);
  const billedDays = estimateBilledDays(input);

  let deductionLabel: string;
  if (billedDays <= 0) {
    deductionLabel = "0 working days will be deducted";
  } else if (
    isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay) &&
    input.shortLeaveDuration
  ) {
    const hours = SHORT_LEAVE_HOURS[input.shortLeaveDuration];
    deductionLabel = `${SHORT_LEAVE_LABELS[input.shortLeaveDuration]} (${hours}h) will be deducted from Casual`;
  } else if (input.type === "HALF_DAY" || input.isHalfDay) {
    deductionLabel = `Half day (${HALF_DAY_HOURS}h) will be deducted from Casual`;
  } else if (billedDays === 1) {
    deductionLabel = `1 working day (${HOURS_PER_DAY}h) will be deducted`;
  } else {
    deductionLabel = `${trimNumber(Math.round(billedDays * 10_000) / 10_000)} working days will be deducted`;
  }

  return { calendarDays, workingDays, nonWorkingDays, billedDays, deductionLabel };
}

export type LeaveTypeOption = {
  type: LeaveType;
  hidden: boolean;
  disabled: boolean;
  hint?: string;
};

export function leaveTypeOptions(input: {
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
  casualRemaining: number;
  compOffRemaining: number;
}): LeaveTypeOption[] {
  const marriedFemale = input.gender === "FEMALE" && input.maritalStatus === "MARRIED";
  const marriedMale = input.gender === "MALE" && input.maritalStatus === "MARRIED";
  const casualGone = input.casualRemaining <= 1e-6;

  return APPLY_LEAVE_TYPES.map((type) => {
    if (type === "MATERNITY") {
      return {
        type,
        hidden: !marriedFemale,
        disabled: !marriedFemale,
        hint: "Only available to married female staff",
      };
    }
    if (type === "PATERNITY") {
      return {
        type,
        hidden: !marriedMale,
        disabled: !marriedMale,
        hint: "Only available to married male staff",
      };
    }
    if (type === "COMP_OFF") {
      const ok = input.compOffRemaining > 1e-6;
      return {
        type,
        hidden: !ok,
        disabled: !ok,
        hint: "No compensatory off balance remaining",
      };
    }
    if (type === "NO_PAY") {
      return {
        type,
        hidden: false,
        disabled: !casualGone,
        hint: casualGone ? undefined : "Available after casual leave is exhausted",
      };
    }
    return { type, hidden: false, disabled: false };
  });
}

export function validateLeaveDraft(input: {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  halfDayPeriod?: HalfDayPeriod | null;
  startTime?: string | null;
  endTime?: string | null;
  shift?: LeaveShiftHours | null;
  existing: LeaveRequest[];
  schedules?: WorkSchedule[];
  managedHolidayKeys?: ReadonlySet<string>;
  balances?: LeaveBalance[];
  compOffRemaining?: number;
  excludeId?: string;
  /** HR-approved annual leave plan dates for the target year (exempt from 30-day advance notice). */
  approvedAnnualPlanDates?: ReadonlySet<string>;
  /** Old quarter dates currently awaiting HR review of a 1-time change request. */
  pendingReplacementOldDates?: ReadonlySet<string>;
  /** HR non-leave months (1-12) for the target year. */
  blockedAnnualMonths?: readonly number[];
  /** HR non-leave specific dates (YYYY-MM-DD) for the target year. */
  blockedAnnualDates?: ReadonlySet<string>;
}): string[] {
  const errors: string[] = [];
  if (!input.startDate) errors.push("Choose a start date");
  if (!input.endDate) errors.push("Choose an end date");
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    errors.push("End date cannot be before the start date");
  }
  if (input.reason.trim().length < 3) {
    errors.push("Please add a short reason (at least 3 characters)");
  }

  const isShort = isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay);
  const singleDay = isShort || input.type === "HALF_DAY" || input.isHalfDay;
  if (singleDay && input.startDate && input.endDate && input.startDate !== input.endDate) {
    errors.push(isShort ? "Short leave must be a single day" : "Half-day leave must be a single day");
  }

  if (isShort && !input.shortLeaveDuration) {
    errors.push("Choose 0.5 hour, 1 hour, or 1.5 hours");
  }

  if ((input.isHalfDay || input.type === "HALF_DAY") && !input.halfDayPeriod) {
    errors.push("Choose Morning or Afternoon for half day");
  }

  if (isShort || input.isHalfDay || input.type === "HALF_DAY") {
    if (!input.startTime) errors.push("Choose a start time");
    if (!input.endTime) errors.push("End time is required");
  }

  if (isShort && input.shortLeaveDuration && input.startTime && input.endTime) {
    const window = resolveShiftWindow(input.shift);
    const start = parseHhMm(input.startTime);
    const end = parseHhMm(input.endTime);
    const shiftStart = parseHhMm(window.startTime);
    const shiftEnd = parseHhMm(window.endTime);
    const breakMins = parseHhMm(window.breakTime);
    const hours = SHORT_LEAVE_HOURS[input.shortLeaveDuration];
    if (start == null || end == null || shiftStart == null || shiftEnd == null || breakMins == null) {
      errors.push("Start and end times must be valid HH:mm values");
    } else {
      if (Math.abs(end - (start + hours * 60)) > 1e-6) {
        errors.push("End time must match start time plus the selected duration");
      }
      if (start < shiftStart || end > shiftEnd) {
        errors.push(`Leave must fall within your shift (${window.startTime}–${window.endTime})`);
      }
      if (start < breakMins && end > breakMins) {
        errors.push(`Short leave cannot cross the lunch break (${window.breakTime})`);
      }
    }
  }

  if ((input.isHalfDay || input.type === "HALF_DAY") && input.halfDayPeriod && input.startTime && input.endTime) {
    const expected = halfDayTimeWindow(input.halfDayPeriod, input.shift);
    if (input.startTime !== expected.startTime || input.endTime !== expected.endTime) {
      errors.push(
        `Half day (${HALF_DAY_PERIOD_LABELS[input.halfDayPeriod]}) must be ${expected.startTime}–${expected.endTime}`,
      );
    }
  }

  let coveredByApprovedAnnualPlan = false;
  if (input.startDate && input.endDate && input.endDate >= input.startDate) {
    const consecutive = calendarDaysInclusive(input.startDate, input.endDate);
    if (input.type !== "MATERNITY" && consecutive > MAX_CONSECUTIVE_DAYS) {
      errors.push("Leave cannot exceed 10 consecutive days");
    }

    const today = isoDate();
    if (input.type === "ANNUAL") {
      const workingKeys: string[] = [];
      const cur = parseLocalDate(input.startDate);
      const endDt = parseLocalDate(input.endDate);
      while (cur <= endDt) {
        const key = toDateKey(cur);
        if (isWorkingDate(key, input.schedules, input.managedHolidayKeys)) {
          workingKeys.push(key);
        }
        cur.setDate(cur.getDate() + 1);
      }

      if (
        input.pendingReplacementOldDates &&
        workingKeys.some((k) => input.pendingReplacementOldDates!.has(k))
      ) {
        errors.push(
          "These annual leave dates currently have a 1-time change request pending HR review",
        );
      }

      coveredByApprovedAnnualPlan =
        Boolean(input.approvedAnnualPlanDates) &&
        workingKeys.length > 0 &&
        workingKeys.every((k) => input.approvedAnnualPlanDates!.has(k));

      if (coveredByApprovedAnnualPlan) {
        if (input.startDate < today) {
          errors.push("Cannot apply for annual leave dates that have already passed");
        }
      } else {
        const blockedMonths = input.blockedAnnualMonths ?? [];
        const blockedDates = input.blockedAnnualDates;
        const blockedHit = workingKeys.find(
          (k) =>
            blockedMonths.includes(Number(k.slice(5, 7))) ||
            Boolean(blockedDates?.has(k)),
        );
        if (blockedHit) {
          errors.push(
            `${blockedHit} falls within an HR non-leave period and cannot be selected for annual leave`,
          );
        }
        const minStart = addDaysIso(today, ADVANCE_NOTICE_DAYS);
        if (input.startDate < minStart) {
          errors.push("Annual and paternity leave must be applied at least 30 days in advance");
        }
      }
    } else if (input.type === "PATERNITY") {
      const minStart = addDaysIso(today, ADVANCE_NOTICE_DAYS);
      if (input.startDate < minStart) {
        errors.push("Annual and paternity leave must be applied at least 30 days in advance");
      }
    }

    const overlap = findOverlapError(input);
    if (overlap) errors.push(overlap);
  }

  if (input.type === "ANNUAL" && input.startDate && !coveredByApprovedAnnualPlan) {
    const year = Number(input.startDate.slice(0, 4));
    const count = input.existing.filter(
      (row) =>
        row.id !== input.excludeId &&
        row.type === "ANNUAL" &&
        ACTIVE_LEAVE_STATUSES.includes(row.status) &&
        Number(row.startDate.slice(0, 4)) === year,
    ).length;
    if (count >= ANNUAL_MAX_APPLICATIONS) {
      errors.push("Annual leave can be applied a maximum of 3 times per year");
    }
  }

  const billed = estimateBilledDays(input);
  if (input.startDate && input.endDate && input.endDate >= input.startDate && billed <= 0) {
    errors.push("The selected dates do not include any working days");
  }

  const casualRemaining = remainingOf(input.balances, "CASUAL");
  if (input.type === "NO_PAY" && casualRemaining > 1e-6) {
    errors.push("No-pay leave is only allowed after casual leave is exhausted");
  }

  const bucket = balanceBucket(input.type);
  if (input.type !== "NO_PAY" && billed > 0) {
    const remaining =
      bucket === "COMP_OFF" ? (input.compOffRemaining ?? remainingOf(input.balances, "COMP_OFF")) : remainingOf(input.balances, bucket);
    if (remaining + 1e-6 < billed) {
      const label = LEAVE_TYPE_LABELS[bucket].toLowerCase();
      const remainingLabel =
        bucket === "CASUAL"
          ? formatCasualBalance(Math.max(0, remaining))
          : formatLeaveDays(Math.max(0, remaining));
      errors.push(`Insufficient ${label} balance (${remainingLabel} remaining)`);
    }
  }

  return errors;
}

function findOverlapError(input: {
  type: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  shortLeaveDuration?: ShortLeaveDuration | null;
  existing: LeaveRequest[];
  excludeId?: string;
}) {
  const conflicts = input.existing.filter(
    (row) =>
      row.id !== input.excludeId &&
      ACTIVE_LEAVE_STATUSES.includes(row.status) &&
      datesOverlap(input.startDate, input.endDate, row.startDate.slice(0, 10), row.endDate.slice(0, 10)),
  );
  if (conflicts.length === 0) return null;

  if (isShortDurationLeave(input.type, input.shortLeaveDuration, input.isHalfDay)) {
    const blocking = conflicts.filter((row) =>
      occupiesFullDay(row.type, row.isHalfDay, row.shortLeaveDuration),
    );
    if (blocking.length > 0) {
      return "Short leave cannot overlap an existing full-day or half-day leave";
    }
    const hours = conflicts
      .filter((row) => isShortDurationLeave(row.type, row.shortLeaveDuration, row.isHalfDay))
      .reduce((sum, row) => sum + row.durationHours, 0);
    const next = input.shortLeaveDuration ? SHORT_LEAVE_HOURS[input.shortLeaveDuration] : 0;
    if (hours + next > MAX_SHORT_LEAVE_HOURS + 1e-6) {
      return "Short leave on the same day cannot exceed 1.5 hours in total";
    }
    return null;
  }

  return "Overlaps with existing leave";
}

function isWorkingDate(
  dateKey: string,
  schedules?: WorkSchedule[],
  managedHolidayKeys?: ReadonlySet<string>,
) {
  if (managedHolidayKeys?.has(dateKey)) return false;
  if (isSriLankaHoliday(dateKey)) return false;
  const date = parseLocalDate(dateKey);
  const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay();
  const scheduled = schedules?.find((row) => row.dayOfWeek === dayOfWeek);
  if (scheduled) return scheduled.isWorking;
  return dayOfWeek >= 1 && dayOfWeek <= 5;
}

function parseLocalDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function trimNumber(value: number) {
  return String(Number(value.toFixed(4)));
}
