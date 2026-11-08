import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export type WorkLogType =
  | "MAINTENANCE"
  | "INSTALLATION"
  | "MEETING"
  | "NETWORK"
  | "HARDWARE"
  | "SOFTWARE"
  | "OTHER";

export type WorkLogTicket = {
  id: string;
  ticketNo: string;
  title: string;
  status: string;
};

export type WorkLog = {
  id: string;
  userId: string;
  date: string;
  workType: WorkLogType;
  title: string;
  description: string;
  minutesSpent: number;
  ticketId: string | null;
  createdAt: string;
  updatedAt: string;
  ticket: WorkLogTicket | null;
};

export type WorkLogPayload = {
  date: string;
  workType: WorkLogType;
  title: string;
  description: string;
  hours: number;
  minutes: number;
  ticketId?: string;
  actorUserId: string;
  actorRole: Role;
};

export const WORK_LOG_TYPES: WorkLogType[] = [
  "MAINTENANCE",
  "INSTALLATION",
  "MEETING",
  "NETWORK",
  "HARDWARE",
  "SOFTWARE",
  "OTHER",
];

export const WORK_LOG_TYPE_LABELS: Record<WorkLogType, string> = {
  MAINTENANCE: "Maintenance",
  INSTALLATION: "Installation",
  MEETING: "Meeting",
  NETWORK: "Network",
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  OTHER: "Other",
};

export function isoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function thisWeekRange() {
  const now = new Date();
  const weekday = now.getDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const from = new Date(now);
  from.setDate(now.getDate() + mondayOffset);
  return { from: isoDate(from), to: isoDate(now) };
}

export function thisMonthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { from: isoDate(from), to: isoDate(to) };
}

/** Inclusive last 30 calendar days ending today (local). */
export function last30DaysRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 29);
  return { from: isoDate(from), to: isoDate(to) };
}

export function formatLogDate(value?: string | null) {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatMinutesSpent(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function splitMinutes(minutes: number) {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

export function fetchWorkLogs(params: {
  actorUserId: string;
  actorRole: Role;
  from?: string;
  to?: string;
  workType?: WorkLogType;
}) {
  return apiGet<WorkLog[]>("/work-logs", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    from: params.from,
    to: params.to,
    workType: params.workType,
  });
}

export function createWorkLog(payload: WorkLogPayload) {
  return apiPost<WorkLog>("/work-logs", payload);
}

export function updateWorkLog(id: string, payload: WorkLogPayload) {
  return apiPatch<WorkLog>(`/work-logs/${id}`, payload);
}

export function deleteWorkLog(id: string, actorUserId: string, actorRole: Role) {
  return apiDelete<{ ok: boolean }>(`/work-logs/${id}`, { actorUserId, actorRole });
}
