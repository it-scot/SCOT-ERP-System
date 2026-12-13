import { apiGet } from "@/lib/api";
import type { Role } from "@/lib/users";
import type { WorkLogType } from "@/lib/work-logs";

export type ReportScope = "TICKETS" | "WORK_LOGS" | "BOTH";

export type TicketReportSummary = {
  opened: number;
  resolved: number;
  reopened: number;
  closed: number;
  avgResolutionHours: number;
};

/** Live helpdesk status counts from the real `tickets` table (no date filter). */
export type LiveTicketStatus = {
  open: number;
  inProgress: number;
  resolved: number;
  reopened: number;
  closed: number;
  total: number;
};

export type TicketsOverTimePoint = {
  date: string;
  label: string;
  opened: number;
  resolved: number;
};

export type StaffPerformanceRow = {
  userId: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
  ticketsSolved: number;
  avgResolutionHours: number;
  reopenRate: number;
  avgRating: number | null;
};

export type WorkLogTypeBreakdown = {
  workType: WorkLogType;
  count: number;
  minutes: number;
  hours: number;
};

export type WorkLogReportSummary = {
  totalLogs: number;
  totalMinutes: number;
  totalHours: number;
  byType: WorkLogTypeBreakdown[];
};

export type ReportActivityItem = {
  id: string;
  kind: "TICKET_OPENED" | "TICKET_CLOSED" | "WORK_LOG";
  at: string;
  title: string;
  detail: string;
};

export type DepartmentReport = {
  from: string;
  to: string;
  type: ReportScope;
  liveStatus: LiveTicketStatus | null;
  ticketSummary: TicketReportSummary | null;
  ticketsOverTime: TicketsOverTimePoint[];
  staff: StaffPerformanceRow[];
  workLogSummary: WorkLogReportSummary | null;
  activity: ReportActivityItem[];
};

export const REPORT_SCOPES: ReportScope[] = ["TICKETS", "WORK_LOGS", "BOTH"];

export const REPORT_SCOPE_LABELS: Record<ReportScope, string> = {
  TICKETS: "Tickets only",
  WORK_LOGS: "Work logs only",
  BOTH: "Both",
};

export function fetchDepartmentReport(params: {
  actorUserId: string;
  actorRole: Role;
  from: string;
  to: string;
  type: ReportScope;
}) {
  return apiGet<DepartmentReport>("/reports/department", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    from: params.from,
    to: params.to,
    type: params.type,
  });
}
