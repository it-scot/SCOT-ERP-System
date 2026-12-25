import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatServiceDuration } from "@/lib/staff-request-duration";
import type { Role } from "@/lib/users";

export { formatServiceDuration };

export type StaffRequestType =
  | "SERVICE_LETTER"
  | "SERVICE_CONFIRMATION"
  | "SALARY_CONFIRMATION"
  | "OTHER";

export type StaffRequestStatus = "PENDING" | "COMPLETED" | "CANCELLED";
export type ResignationStatus =
  | "WITHDRAWAL_OPEN"
  | "CONFIRMED"
  | "WITHDRAWN"
  | "COMPLETED"
  | "RESIGNED";
export type HandoverStageStatus = "PENDING" | "INITIATED" | "COMPLETED";

export type StaffRequestDocumentMeta = {
  id: string;
  requestId: string;
  userId: string;
  fileName: string;
  createdAt: string;
};

export type StaffRequestFile = StaffRequestDocumentMeta & {
  request: {
    id: string;
    type: StaffRequestType;
    subject: string;
    status: StaffRequestStatus;
    createdAt: string;
  };
};

export type StaffRequestRecord = {
  id: string;
  userId: string;
  type: StaffRequestType;
  addressedTo: string;
  subject: string;
  purpose: string;
  additionalInfo: string | null;
  status: StaffRequestStatus;
  createdAt: string;
  user?: ResignationPerson;
  documents?: StaffRequestDocumentMeta[];
};

export type StaffRequestInboxGroup = {
  user: ResignationPerson;
  requests: StaffRequestRecord[];
};

export type ResignationPerson = {
  id: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  employeeId: string | null;
  email: string;
  designation: string | null;
  joinedAt: string | null;
  department: { id: string; name: string } | null;
};

export type ResignationRecord = {
  id: string;
  userId: string;
  reason: string;
  submittedAt: string;
  lastWorkingDay: string;
  handoverAt: string;
  status: ResignationStatus;
  withdrawalDeadline: string;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  workHandoverStatus: HandoverStageStatus;
  adminHandoverStatus: HandoverStageStatus;
  itHandoverStatus: HandoverStageStatus;
  progressPercent: number;
  remainingNoticeDays: number;
  remainingWithdrawalDays: number;
  canWithdraw: boolean;
  noticeStage: string;
  user: ResignationPerson;
  handoverItems: Array<{
    id: string;
    assignmentId: string;
    assetCode: string;
    assetName: string;
    category: "IT" | "NON_IT";
    returned: boolean;
    condition?: "EXCELLENT" | "GOOD" | "FAIR" | "DAMAGED" | null;
    exceptionFlag?: boolean;
    notes: string | null;
  }>;
  auditEvents?: Array<{
    id: string;
    action: string;
    note: string | null;
    createdAt: string;
    actor: { firstName: string | null; lastName: string | null; fullName: string };
  }>;
};

export type Eligibility = {
  joinedAt: string | null;
  serviceDuration: { years: number; months: number; days: number };
  serviceLetterEligible: boolean;
  earliestLastWorkingDay: string;
  handoverSlots: string[];
  today: string;
};

export type AssignedAssetRow = {
  assignmentId: string;
  assignedAt?: string | null;
  notes: string | null;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    type: string;
    brand: string;
    model: string;
    serialNumber?: string | null;
    condition?: "EXCELLENT" | "GOOD" | "FAIR" | "DAMAGED" | null;
    specifications?: Record<string, unknown> | null;
    category: "IT" | "NON_IT";
    status: string;
  };
};

export type HandoverConfirmItemPayload = {
  assignmentId: string;
  returned: boolean;
  condition?: "EXCELLENT" | "GOOD" | "FAIR" | "DAMAGED";
  exceptionFlag?: boolean;
  notes?: string;
};

export type CampusCalendarEvent = {
  id: string;
  kind: "HR_MEETING" | "RESIGNATION" | "ASSET_HANDOVER" | "LAST_WORKING_DAY";
  title: string;
  startAt: string;
  endAt: string;
  details: Record<string, unknown> | null;
};

export const REQUEST_TYPE_LABELS: Record<StaffRequestType, string> = {
  SERVICE_LETTER: "Service Letter",
  SERVICE_CONFIRMATION: "Service Confirmation",
  SALARY_CONFIRMATION: "Salary Confirmation",
  OTHER: "Other Request",
};

export const RESIGNATION_STATUS_LABELS: Record<ResignationStatus, string> = {
  WITHDRAWAL_OPEN: "Withdrawal open",
  CONFIRMED: "Permanent resignation",
  WITHDRAWN: "Withdrawn",
  COMPLETED: "Ready for HR",
  RESIGNED: "Resigned",
};

export function fetchEligibility(actorUserId: string) {
  return apiGet<Eligibility>("/staff-requests/eligibility", { actorUserId });
}

export type HrMeetingRecord = {
  id: string;
  meetingAt: string;
  meetingEndAt: string | null;
  reason: string;
  location: string;
  bookingId: string | null;
  createdAt: string;
};

export function fetchMyRequests(actorUserId: string) {
  return apiGet<{
    requests: StaffRequestRecord[];
    resignation: ResignationRecord | null;
    hrMeetings?: HrMeetingRecord[];
  }>("/staff-requests/mine", { actorUserId });
}

export function createStaffRequest(body: {
  userId: string;
  type: StaffRequestType;
  addressedTo: string;
  subject: string;
  purpose: string;
  additionalInfo?: string;
}) {
  return apiPost<StaffRequestRecord>("/staff-requests", body);
}

export function fetchStaffRequestInbox(actorUserId: string, actorRole: Role) {
  return apiGet<StaffRequestInboxGroup[]>("/staff-requests/inbox", { actorUserId, actorRole });
}

export function fetchStaffRequestFiles(
  actorUserId: string,
  actorRole: Role,
  userId?: string,
) {
  return apiGet<StaffRequestFile[]>("/staff-requests/files", {
    actorUserId,
    actorRole,
    ...(userId ? { userId } : {}),
  });
}

export function fetchStaffRequestFile(id: string, actorUserId: string, actorRole: Role) {
  return apiGet<StaffRequestDocumentMeta & { fileUrl: string }>(
    `/staff-requests/files/${id}`,
    { actorUserId, actorRole },
  );
}

export function uploadStaffRequestDocument(
  id: string,
  body: { actorUserId: string; actorRole: Role; fileUrl: string; fileName: string },
) {
  return apiPost<StaffRequestDocumentMeta>(`/staff-requests/${id}/documents`, body);
}

export function completeStaffRequest(id: string, actorUserId: string, actorRole: Role) {
  return apiPatch<StaffRequestRecord>(`/staff-requests/${id}/complete`, {
    actorUserId,
    actorRole,
  });
}

export type HrMeetingAvailability = {
  date: string;
  location: string;
  blockedReason?: string | null;
  holidayName?: string | null;
  booked: Array<{ start: string; end: string }>;
  slots: Array<{ start: string; end: string; available: boolean }>;
};

export function fetchHrMeetingAvailability(actorUserId: string, date: string) {
  return apiGet<HrMeetingAvailability>("/staff-requests/hr-meeting/availability", {
    actorUserId,
    date,
  });
}

export function createHrMeeting(body: {
  userId: string;
  meetingDate: string;
  meetingTime: string;
  meetingEndTime: string;
  reason: string;
}) {
  return apiPost("/staff-requests/hr-meeting", body);
}

export function cancelHrMeeting(id: string, userId: string, reason: string) {
  return apiPatch(`/staff-requests/hr-meeting/${id}/cancel`, { userId, reason });
}

export function submitResignation(body: {
  userId: string;
  reason: string;
  lastWorkingDay: string;
  handoverDate: string;
  handoverTime: string;
}) {
  return apiPost<ResignationRecord>("/staff-requests/resignations", body);
}

export function fetchResignations(actorUserId: string, actorRole: Role) {
  return apiGet<ResignationRecord[]>("/staff-requests/resignations", {
    actorUserId,
    actorRole,
  });
}

export function withdrawResignation(id: string, userId: string, reason: string) {
  return apiPatch(`/staff-requests/resignations/${id}/withdraw`, { userId, reason });
}

export function initiateWorkHandover(id: string, actorUserId: string, actorRole: Role) {
  return apiPatch<ResignationRecord>(
    `/staff-requests/resignations/${id}/work-handover/initiate`,
    { actorUserId, actorRole },
  );
}

export function completeWorkHandover(id: string, actorUserId: string, actorRole: Role) {
  return apiPatch<ResignationRecord>(
    `/staff-requests/resignations/${id}/work-handover/complete`,
    { actorUserId, actorRole },
  );
}

export function fetchHandoverAssets(
  id: string,
  actorUserId: string,
  kind: "admin" | "it",
) {
  return apiGet<AssignedAssetRow[]>(`/staff-requests/resignations/${id}/assets/${kind}`, {
    actorUserId,
  });
}

export function confirmAdminHandover(
  id: string,
  actorUserId: string,
  actorRole: Role,
  items: HandoverConfirmItemPayload[],
) {
  return apiPatch<ResignationRecord>(`/staff-requests/resignations/${id}/admin-handover`, {
    actorUserId,
    actorRole,
    items,
  });
}

export function confirmItHandover(
  id: string,
  actorUserId: string,
  actorRole: Role,
  items: HandoverConfirmItemPayload[],
) {
  return apiPatch<ResignationRecord>(`/staff-requests/resignations/${id}/it-handover`, {
    actorUserId,
    actorRole,
    items,
  });
}

export function fetchCampusCalendar(actorUserId: string, from: string, to: string) {
  return apiGet<CampusCalendarEvent[]>("/staff-requests/calendar", {
    actorUserId,
    from,
    to,
  });
}

