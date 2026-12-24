import { apiGet, apiPatch, apiPost, type PaginatedResponse } from "@/lib/api";
import { formatStaffCardName, type Role } from "@/lib/users";

export type TicketCategory = "NETWORK" | "HARDWARE" | "SOFTWARE" | "ACCOUNT" | "OTHER";
export type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "REOPENED" | "CLOSED";
export type TicketSolvingType = "ONSITE" | "REMOTE";

export type TicketPerson = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  employeeId: string | null;
  role: Role;
  department: { id: string; name: string; code: string | null } | null;
  profileImageUrl?: string | null;
};

export type TicketFeedback = {
  id: string;
  issueFixed: boolean;
  rating: number;
  comment?: string | null;
  createdAt?: string;
  submittedById?: string;
};

export type TicketMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  sender: TicketPerson;
};

export type TicketLastMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  senderName: string;
};

export type TicketListItem = {
  id: string;
  ticketNo: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  attachmentFileName: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  solvingType: TicketSolvingType | null;
  queueNumber: number | null;
  queueDate: string | null;
  ticketsAhead: number | null;
  createdBy: TicketPerson;
  assignees: TicketPerson[];
  feedback: Pick<TicketFeedback, "id" | "issueFixed" | "rating"> | null;
  _count: { messages: number };
  unreadCount: number;
  lastMessage: TicketLastMessage | null;
};

export type TicketDetail = TicketListItem & {
  attachmentUrl: string | null;
  messages: TicketMessage[];
  feedback: TicketFeedback | null;
  counterpartLastReadAt: string | null;
};

export type TicketSummary = {
  open: number;
  inProgress: number;
  resolved: number;
  reopened: number;
  closed: number;
  active: number;
};

export type TicketBoardItem = {
  id: string;
  ticketNo: string;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  solvingType: TicketSolvingType | null;
  createdById: string;
  department: string;
};

export type TicketStaffOptions = {
  available: TicketPerson[];
  assigned: TicketPerson[];
};

export type TicketsFilters = {
  actorUserId: string;
  actorRole: Role;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  sort?: "priority" | "createdAt" | "queueNumber";
  order?: "asc" | "desc";
};

export type CreateTicketPayload = {
  title: string;
  description: string;
  category: TicketCategory;
  priority?: TicketPriority;
  attachmentUrl?: string;
  attachmentFileName?: string;
  createdById: string;
  actorRole: Role;
};

export const TICKET_CATEGORIES: TicketCategory[] = [
  "NETWORK",
  "HARDWARE",
  "SOFTWARE",
  "ACCOUNT",
  "OTHER",
];

export const TICKET_PRIORITIES: TicketPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export const TICKET_STATUSES: TicketStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "REOPENED",
  "CLOSED",
];

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  NETWORK: "Network",
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  ACCOUNT: "Account",
  OTHER: "Other",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In-Progress",
  RESOLVED: "Resolved",
  REOPENED: "Reopened",
  CLOSED: "Closed",
};

export const TICKET_SOLVING_TYPES: TicketSolvingType[] = ["ONSITE", "REMOTE"];

export const TICKET_SOLVING_LABELS: Record<TicketSolvingType, string> = {
  ONSITE: "On-site",
  REMOTE: "Remote",
};

export const TICKET_STATUS_FLOW: TicketStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

export const TICKET_TIMELINE_STEPS: Array<{
  status: Exclude<TicketStatus, "REOPENED">;
  label: string;
}> = [
  { status: "OPEN", label: "Open" },
  { status: "IN_PROGRESS", label: "In-Progress" },
  { status: "RESOLVED", label: "Resolved" },
  { status: "CLOSED", label: "Closed" },
];

export function nextTicketStatus(status: TicketStatus): TicketStatus | null {
  if (status === "REOPENED") return "IN_PROGRESS";
  if (status === "OPEN") return "IN_PROGRESS";
  if (status === "IN_PROGRESS") return "RESOLVED";
  return null;
}

export function ticketStatusIndex(status: TicketStatus) {
  if (status === "REOPENED") return 0;
  return Math.max(0, TICKET_STATUS_FLOW.indexOf(status));
}

/** 0–1 fill for the connector line. Closed fills fully. */
export function ticketTimelineProgress(status: TicketStatus) {
  const index = ticketStatusIndex(status);
  return index / (TICKET_TIMELINE_STEPS.length - 1);
}

export function isDiQueueStatus(status: TicketStatus) {
  return status === "OPEN" || status === "IN_PROGRESS" || status === "REOPENED";
}

export function formatQueuePosition(ticket: Pick<TicketListItem, "queueNumber" | "ticketsAhead">) {
  if (ticket.queueNumber == null) return null;
  const ahead = ticket.ticketsAhead ?? Math.max(0, ticket.queueNumber - 1);
  if (ahead === 0) return `Your queue number: #${ticket.queueNumber} (you are next)`;
  return `Your queue number: #${ticket.queueNumber} (${ahead} ticket${ahead === 1 ? "" : "s"} ahead of you)`;
}

export function canRaiseTicket(role: Role) {
  return (
    role === "EMPLOYEE" ||
    role === "HOD" ||
    role === "DEPUTY_HOD" ||
    role === "COO" ||
    role === "CEO" ||
    role === "CFO" ||
    role === "CAO" ||
    role === "HR" ||
    role === "ADMIN_LOGISTICS"
  );
}

export function raiserDepartment(ticket: Pick<TicketListItem, "createdBy">) {
  return ticket.createdBy.department?.name ?? "—";
}

export function formatAssignees(assignees: TicketPerson[] | undefined) {
  const names = (assignees ?? []).map((person) => formatStaffCardName(person));
  if (names.length === 0) return "Unassigned";
  if (names.length === 1) return names[0] ?? "Unassigned";
  return `${names[0]} +${names.length - 1}`;
}

export function isTicketParticipant(ticket: TicketListItem, userId: string, actorRole: Role) {
  if (actorRole === "DI") return true;
  if (ticket.createdById === userId) return true;
  return (ticket.assignees ?? []).some((person) => person.id === userId);
}

export function formatTicketDate(value?: string | null) {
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

export function formatTicketTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function previewTicketMessage(body?: string | null, max = 72) {
  const text = body?.replace(/\s+/g, " ").trim() ?? "";
  if (!text) return "No messages yet";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function isMessageReadByCounterpart(
  createdAt: string,
  counterpartLastReadAt?: string | null,
) {
  if (!counterpartLastReadAt) return false;
  const sent = new Date(createdAt).getTime();
  const read = new Date(counterpartLastReadAt).getTime();
  if (Number.isNaN(sent) || Number.isNaN(read)) return false;
  return sent <= read;
}

export function groupTicketMessages(messages: TicketMessage[]) {
  const groups: TicketMessage[][] = [];
  for (const message of messages) {
    const group = groups[groups.length - 1];
    const previous = group?.[group.length - 1];
    const sameSender = previous?.senderId === message.senderId;
    const closeInTime =
      previous &&
      new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() <
        5 * 60 * 1000;
    if (sameSender && closeInTime) {
      group.push(message);
    } else {
      groups.push([message]);
    }
  }
  return groups;
}

export function fetchTickets(filters: TicketsFilters) {
  return apiGet<TicketListItem[]>("/tickets", {
    actorUserId: filters.actorUserId,
    actorRole: filters.actorRole,
    status: filters.status,
    priority: filters.priority,
    category: filters.category,
    sort: filters.sort,
    order: filters.order,
  });
}

export function fetchTicketsPage(
  filters: TicketsFilters & { page: number; limit: number },
) {
  return apiGet<PaginatedResponse<TicketListItem>>("/tickets", {
    actorUserId: filters.actorUserId,
    actorRole: filters.actorRole,
    status: filters.status,
    priority: filters.priority,
    category: filters.category,
    sort: filters.sort,
    order: filters.order,
    page: String(filters.page),
    limit: String(filters.limit),
  });
}

export function fetchTicket(id: string, actorUserId: string, actorRole: Role) {
  return apiGet<TicketDetail>(`/tickets/${id}`, { actorUserId, actorRole });
}

export function fetchTicketSummary(actorUserId: string, actorRole: Role) {
  return apiGet<TicketSummary>("/tickets/summary", { actorUserId, actorRole });
}

export function createTicket(payload: CreateTicketPayload) {
  return apiPost<TicketDetail>("/tickets", payload);
}

export function updateTicketStatus(
  id: string,
  payload: { status: TicketStatus; actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/status`, payload);
}

export function sendTicketMessage(
  id: string,
  payload: { body: string; senderId: string; actorRole: Role },
) {
  return apiPost<TicketDetail>(`/tickets/${id}/messages`, payload);
}

export function markTicketRead(
  id: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/read`, payload);
}

export function submitTicketFeedback(
  id: string,
  payload: {
    issueFixed: boolean;
    rating: number;
    comment?: string;
    submittedById: string;
    actorRole: Role;
  },
) {
  return apiPost<TicketDetail>(`/tickets/${id}/feedback`, payload);
}

export function fetchTicketBoard(actorUserId: string, actorRole: Role) {
  return apiGet<TicketBoardItem[]>("/tickets/board", { actorUserId, actorRole });
}

export function fetchAvailableTicketStaff(
  actorUserId: string,
  actorRole: Role,
  ticketId?: string,
) {
  return apiGet<TicketStaffOptions>("/tickets/staff/available", {
    actorUserId,
    actorRole,
    ticketId,
  });
}

export function assignTicket(
  id: string,
  payload: { assigneeIds: string[]; actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/assign`, payload);
}

export function updateTicketSolvingType(
  id: string,
  payload: { solvingType: TicketSolvingType; actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/solving-type`, payload);
}

export function updateTicketPriority(
  id: string,
  payload: { priority: TicketPriority; actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/priority`, payload);
}

export function updateTicketQueueNumber(
  id: string,
  payload: { queueNumber: number; actorUserId: string; actorRole: Role },
) {
  return apiPatch<TicketDetail>(`/tickets/${id}/queue`, payload);
}
