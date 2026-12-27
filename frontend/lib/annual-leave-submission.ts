import { apiGet, apiPatch, apiPost } from "@/lib/api";

export type AnnualLeaveSubmissionStatus = "PENDING" | "APPROVED" | "REJECTED";

export type AnnualEntitlementBasis = {
  entitledDays: number;
  serviceYear: number | null;
  joiningQuarter: 1 | 2 | 3 | 4 | null;
  joinedDate: string | null;
  summary: string;
};

export type AnnualLeaveQuarterStatus =
  | "UPCOMING"
  | "ACTION_REQUIRED"
  | "CONFIRMED"
  | "CHANGE_PENDING"
  | "COMPLETED";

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

export type PendingAnnualLeaveChange = {
  quarterIndex: number;
  oldDates: string[];
  newDates: string[];
  note: string | null;
  status: AnnualLeaveSubmissionStatus;
  rejectionReason: string | null;
  requestedAt: string | null;
  reviewedAt: string | null;
};

export type AnnualLeaveWindowInfo = {
  id: string;
  targetYear: number;
  deadline: string; // YYYY-MM-DD
  isOpen: boolean;
  blockedMonths: number[];
  blockedDates: string[];
  openedAt: string;
  openedByName?: string;
  submissionCount?: number;
};

export type AnnualLeaveSubmissionItem = {
  id: string;
  windowId: string;
  userId: string;
  targetYear: number;
  dates: string[];
  totalDays: number;
  entitledDays: number;
  entitlementBasis?: AnnualEntitlementBasis | null;
  status: AnnualLeaveSubmissionStatus;
  note: string | null;
  rejectionReason: string | null;
  changeCount?: number;
  remainingChanges?: number;
  pendingChange?: PendingAnnualLeaveChange | null;
  reviewedAt: string | null;
  reviewedBy: { id: string; name: string } | null;
  submittedAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    employeeId: string;
    email: string;
    joinedAt?: string | null;
    staffType?: "ACADEMIC" | "NON_ACADEMIC";
    workSchedules?: WorkDayFlag[];
    department: { id: string; name: string; code: string } | null;
  };
};

export type WorkDayFlag = {
  dayOfWeek: number;
  isWorking: boolean;
};

export type MyAnnualLeavePlanResponse = {
  targetYear: number;
  entitledDays: number;
  entitlementBasis?: AnnualEntitlementBasis | null;
  holidays: string[];
  holidayNames: Record<string, string>;
  holidayKinds?: Record<string, "poya" | "public" | "company">;
  blockedMonths?: number[];
  blockedDates?: string[];
  schedules: WorkDayFlag[];
  staffType: "ACADEMIC" | "NON_ACADEMIC";
  quarters?: AnnualLeaveQuarterBlock[];
  changeCount?: number;
  remainingChanges?: number;
  window: AnnualLeaveWindowInfo | null;
  submission: AnnualLeaveSubmissionItem | null;
};

export type AnnualLeaveDueReminder = {
  targetYear: number;
  submissionId: string;
  quarter: AnnualLeaveQuarterBlock;
  entitledDays: number;
  entitlementBasis?: AnnualEntitlementBasis | null;
  remainingChanges: number;
  changeCount: number;
  plan: MyAnnualLeavePlanResponse;
};

export type AnnualLeaveRemindersResponse = {
  today: string;
  currentYear: number;
  currentPlan: MyAnnualLeavePlanResponse;
  dueReminders: AnnualLeaveDueReminder[];
};

export type AnnualLeaveWindowResponse = {
  targetYear: number;
  defaultDeadline: string;
  window: AnnualLeaveWindowInfo | null;
};

export type HrAnnualLeaveListResponse = AnnualLeaveWindowResponse & {
  holidays?: string[];
  holidayNames?: Record<string, string>;
  holidayKinds?: Record<string, "poya" | "public" | "company">;
  items: AnnualLeaveSubmissionItem[];
};

export type TeamAnnualLeaveItem = AnnualLeaveSubmissionItem & {
  quarters?: AnnualLeaveQuarterBlock[];
};

export type TeamAnnualLeaveListResponse = AnnualLeaveWindowResponse & {
  teamCount: number;
  holidays?: string[];
  holidayNames?: Record<string, string>;
  holidayKinds?: Record<string, "poya" | "public" | "company">;
  items: TeamAnnualLeaveItem[];
};

export const ANNUAL_SUBMISSION_STATUS_LABELS: Record<AnnualLeaveSubmissionStatus, string> = {
  PENDING: "Pending HR review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const ANNUAL_SUBMISSION_STATUS_BADGE: Record<AnnualLeaveSubmissionStatus, string> = {
  PENDING:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
  APPROVED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
  REJECTED:
    "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
};

/** Group sorted YYYY-MM-DD dates into contiguous calendar date ranges for clean summaries. */
export function groupDateRanges(dates: string[]): Array<{ start: string; end: string; count: number }> {
  const sorted = [...new Set(dates)].sort();
  if (sorted.length === 0) return [];
  const ranges: Array<{ start: string; end: string; count: number }> = [];
  let start = sorted[0];
  let prev = sorted[0];
  let count = 1;

  const toMs = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };

  for (let i = 1; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const diff = Math.round((toMs(curr) - toMs(prev)) / 86_400_000);
    if (diff === 1) {
      prev = curr;
      count += 1;
    } else {
      ranges.push({ start, end: prev, count });
      start = curr;
      prev = curr;
      count = 1;
    }
  }
  ranges.push({ start, end: prev, count });
  return ranges;
}

/** Check if a YYYY-MM-DD date is a working day (matches backend leave-rules.ts ISO 1=Mon..7=Sun). */
export function isWorkingDayKey(
  iso: string,
  staffType: "ACADEMIC" | "NON_ACADEMIC",
  schedules: WorkDayFlag[],
  holidaySet: ReadonlySet<string>,
): boolean {
  if (holidaySet.has(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dayOfWeek = jsDay === 0 ? 7 : jsDay; // ISO 1=Mon .. 7=Sun
  if (schedules.length > 0) {
    const match = schedules.find((s) => s.dayOfWeek === dayOfWeek);
    if (match) return match.isWorking;
  }
  if (staffType === "ACADEMIC") {
    return dayOfWeek !== 2 && dayOfWeek !== 3; // Academic off Tue & Wed by default
  }
  return dayOfWeek !== 6 && dayOfWeek !== 7; // Non-academic off Sat & Sun by default
}

/**
 * Compute longest consecutive calendar-day span of selected leave days,
 * including off-days and holidays before, between, and after each contiguous leave block.
 */
export function maxConsecutiveSelectedDays(
  dates: string[],
  isWorking: (iso: string) => boolean,
): number {
  const sorted = [...new Set(dates)].sort();
  if (sorted.length === 0) return 0;

  const toDate = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const toKey = (dt: Date) =>
    `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;

  const parsed = sorted.map(toDate);
  const blocks: Array<{ start: Date; end: Date }> = [
    { start: parsed[0], end: parsed[0] },
  ];

  for (let i = 1; i < parsed.length; i += 1) {
    const prev = parsed[i - 1];
    const curr = parsed[i];
    const diff = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    let connected = diff <= 1;
    if (diff > 1) {
      let hasWorkingGap = false;
      const cursor = new Date(prev.getTime() + 86_400_000);
      while (cursor.getTime() < curr.getTime()) {
        if (isWorking(toKey(cursor))) {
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

  let best = 0;
  for (const block of blocks) {
    let expandedStart = new Date(block.start.getTime());
    for (let steps = 0; steps < 30; steps += 1) {
      const prevDay = new Date(expandedStart.getTime() - 86_400_000);
      if (isWorking(toKey(prevDay))) break;
      expandedStart = prevDay;
    }

    let expandedEnd = new Date(block.end.getTime());
    for (let steps = 0; steps < 30; steps += 1) {
      const nextDay = new Date(expandedEnd.getTime() + 86_400_000);
      if (isWorking(toKey(nextDay))) break;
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

export function formatShortIsoDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function fetchAnnualLeaveWindow(targetYear?: number) {
  const qs = targetYear ? `?targetYear=${targetYear}` : "";
  return apiGet<AnnualLeaveWindowResponse>(`/leaves/annual-submissions/window${qs}`);
}

export function fetchMyAnnualLeavePlan(userId: string, targetYear?: number) {
  const qs = new URLSearchParams({ userId });
  if (targetYear) qs.set("targetYear", String(targetYear));
  return apiGet<MyAnnualLeavePlanResponse>(`/leaves/annual-submissions/mine?${qs}`);
}

export function fetchAnnualLeaveReminders(userId: string, targetYear?: number) {
  const qs = new URLSearchParams({ userId });
  if (targetYear) qs.set("targetYear", String(targetYear));
  return apiGet<AnnualLeaveRemindersResponse>(`/leaves/annual-submissions/reminders?${qs}`);
}

export function openAnnualLeaveWindow(body: {
  actorUserId: string;
  actorRole: "HR";
  targetYear: number;
  deadline: string;
  isOpen?: boolean;
  blockedMonths?: number[];
  blockedDates?: string[];
}) {
  return apiPost<{
    targetYear: number;
    notifiedCount: number;
    window: AnnualLeaveWindowInfo;
  }>("/leaves/annual-submissions/window", body);
}

export function submitAnnualLeavePlan(body: {
  userId: string;
  targetYear: number;
  dates: string[];
  note?: string;
}) {
  return apiPost<AnnualLeaveSubmissionItem>("/leaves/annual-submissions", body);
}

export function requestAnnualLeaveQuarterChange(
  id: string,
  body: {
    userId: string;
    quarterIndex: number;
    newDates: string[];
    note?: string;
  },
) {
  return apiPost<AnnualLeaveSubmissionItem>(
    `/leaves/annual-submissions/${id}/request-change`,
    body,
  );
}

export function approveAnnualLeaveQuarterChange(
  id: string,
  body: { actorUserId: string; actorRole: "HR" },
) {
  return apiPatch<AnnualLeaveSubmissionItem>(
    `/leaves/annual-submissions/${id}/approve-change`,
    body,
  );
}

export function rejectAnnualLeaveQuarterChange(
  id: string,
  body: { actorUserId: string; actorRole: "HR"; rejectionReason: string },
) {
  return apiPatch<AnnualLeaveSubmissionItem>(
    `/leaves/annual-submissions/${id}/reject-change`,
    body,
  );
}

/** Client-side description of annual entitlement from joining date for any calendar year (UTC-safe). */
export function describeClientAnnualEntitlement(
  joinedAt: string | null | undefined,
  targetYear: number,
): string | null {
  if (!joinedAt) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(joinedAt.trim());
  let joinedYear: number;
  let joinedMonthZero: number;
  if (match) {
    joinedYear = Number(match[1]);
    joinedMonthZero = Number(match[2]) - 1;
  } else {
    const parsed = new Date(joinedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    joinedYear = parsed.getUTCFullYear();
    joinedMonthZero = parsed.getUTCMonth();
  }
  const serviceYear = targetYear - joinedYear + 1;
  const q = Math.floor(joinedMonthZero / 3) + 1;
  const qRange = q === 1 ? "Jan–Mar" : q === 2 ? "Apr–Jun" : q === 3 ? "Jul–Sep" : "Oct–Dec";
  if (serviceYear <= 1) return `Joined Q${q} ${joinedYear} (${qRange}) · Year 1`;
  if (serviceYear === 2) {
    const days = q === 1 ? 14 : q === 2 ? 10 : q === 3 ? 7 : 4;
    return `Joined Q${q} ${joinedYear} (${qRange}) · Year 2 (${days}d)`;
  }
  return `Year ${serviceYear} (2+ yrs since ${joinedYear}) · 14d`;
}

export function fetchHrAnnualLeaveSubmissions(
  actorUserId: string,
  targetYear?: number,
  status?: AnnualLeaveSubmissionStatus,
) {
  const qs = new URLSearchParams({ actorUserId });
  if (targetYear) qs.set("targetYear", String(targetYear));
  if (status) qs.set("status", status);
  return apiGet<HrAnnualLeaveListResponse>(`/leaves/annual-submissions?${qs}`);
}

export function fetchTeamAnnualLeaveSubmissions(
  actorUserId: string,
  targetYear?: number,
  status?: AnnualLeaveSubmissionStatus,
) {
  const qs = new URLSearchParams({ actorUserId });
  if (targetYear) qs.set("targetYear", String(targetYear));
  if (status) qs.set("status", status);
  return apiGet<TeamAnnualLeaveListResponse>(`/leaves/annual-submissions/team?${qs}`);
}

export function approveAnnualLeaveSubmission(
  id: string,
  body: { actorUserId: string; actorRole: "HR" },
) {
  return apiPatch<AnnualLeaveSubmissionItem>(
    `/leaves/annual-submissions/${id}/approve`,
    body,
  );
}

export function rejectAnnualLeaveSubmission(
  id: string,
  body: { actorUserId: string; actorRole: "HR"; rejectionReason: string },
) {
  return apiPatch<AnnualLeaveSubmissionItem>(
    `/leaves/annual-submissions/${id}/reject`,
    body,
  );
}
