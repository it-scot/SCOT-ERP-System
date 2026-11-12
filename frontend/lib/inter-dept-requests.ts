import { apiGet, apiPatch, apiPost } from "@/lib/api";
import {
  assertTicketAttachmentFile,
  readFileAsDataUrl,
  TICKET_ATTACHMENT_ACCEPT,
} from "@/lib/files";
import type { TaskAttachment, TaskPerson, TaskPriority } from "@/lib/tasks";

export type InterDeptRequestStatus =
  | "REQUESTED"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DELIVERED"
  | "CANCELLED";

export type InterDeptAssignmentStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export type InterDeptAssignment = {
  id: string;
  requestId: string;
  assignedToId: string;
  status: InterDeptAssignmentStatus;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  assignedTo: TaskPerson;
};

export type InterDeptRequest = {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  dueDate: string;
  status: InterDeptRequestStatus;
  attachments: TaskAttachment[];
  resultMessage: string | null;
  resultAttachments: TaskAttachment[];
  fromHodId: string;
  fromDepartmentId: string;
  toHodId: string;
  toDepartmentId: string;
  createdAt: string;
  updatedAt: string;
  assignedAt: string | null;
  completedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  fromHod: TaskPerson;
  toHod: TaskPerson;
  fromDepartment: { id: string; name: string; code: string | null };
  toDepartment: { id: string; name: string; code: string | null };
  assignments: InterDeptAssignment[];
};

export type MyInterDeptAssignment = InterDeptAssignment & {
  request: InterDeptRequest;
};

export type CreateInterDeptRequestPayload = {
  fromHodId: string;
  toHodId: string;
  title: string;
  description?: string;
  dueDate: string;
  priority?: TaskPriority;
  attachments?: TaskAttachment[];
};

export const INTER_DEPT_STATUSES: InterDeptRequestStatus[] = [
  "REQUESTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "DELIVERED",
  "CANCELLED",
];

export const INTER_DEPT_STATUS_LABELS: Record<InterDeptRequestStatus, string> = {
  REQUESTED: "Requested",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const INTER_DEPT_ASSIGNMENT_NEXT: Partial<
  Record<InterDeptAssignmentStatus, InterDeptAssignmentStatus>
> = {
  PENDING: "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

export const INTER_DEPT_ASSIGNMENT_NEXT_LABEL: Partial<
  Record<InterDeptAssignmentStatus, string>
> = {
  PENDING: "Start work",
  IN_PROGRESS: "Mark completed",
};

export const INTER_DEPT_ATTACHMENT_ACCEPT = TICKET_ATTACHMENT_ACCEPT;
/** Matches backend `@ArrayMaxSize(5)` on create / deliver DTOs. */
export const INTER_DEPT_ATTACHMENT_MAX = 5;

export function canCancelInterDeptRequest(status: InterDeptRequestStatus) {
  return status !== "DELIVERED" && status !== "CANCELLED";
}

export function canAssignInterDeptRequest(status: InterDeptRequestStatus) {
  return status === "REQUESTED" || status === "ASSIGNED" || status === "IN_PROGRESS";
}

export function canDeliverInterDeptRequest(status: InterDeptRequestStatus) {
  return status === "COMPLETED";
}

export function interDeptRequestHref(requestId?: string | null) {
  if (!requestId) return "/tasks?tab=requests";
  return `/tasks?tab=requests&request=${requestId}`;
}

export function fetchInterDeptHods(actorUserId: string) {
  return apiGet<TaskPerson[]>("/inter-dept-requests/hods", { actorUserId });
}

export function fetchOutgoingInterDeptRequests(hodUserId: string, status?: string) {
  return apiGet<InterDeptRequest[]>("/inter-dept-requests/outgoing", {
    hodUserId,
    status,
  });
}

export function fetchIncomingInterDeptRequests(hodUserId: string, status?: string) {
  return apiGet<InterDeptRequest[]>("/inter-dept-requests/incoming", {
    hodUserId,
    status,
  });
}

export function fetchMyInterDeptAssignments(userId: string) {
  return apiGet<MyInterDeptAssignment[]>("/inter-dept-requests/my-assignments", {
    userId,
  });
}

export function fetchInterDeptRequest(id: string, actorUserId: string) {
  return apiGet<InterDeptRequest>(`/inter-dept-requests/${id}`, { actorUserId });
}

export function createInterDeptRequest(payload: CreateInterDeptRequestPayload) {
  return apiPost<InterDeptRequest>("/inter-dept-requests", payload);
}

export function assignInterDeptRequest(
  id: string,
  actorUserId: string,
  assignedToIds: string[],
) {
  return apiPatch<InterDeptRequest>(`/inter-dept-requests/${id}/assign`, {
    actorUserId,
    assignedToIds,
  });
}

export function updateInterDeptAssignmentStatus(
  requestId: string,
  assignmentId: string,
  actorUserId: string,
  status: InterDeptAssignmentStatus,
) {
  return apiPatch<InterDeptRequest>(
    `/inter-dept-requests/${requestId}/assignments/${assignmentId}/status`,
    { actorUserId, status },
  );
}

export function deliverInterDeptRequest(
  id: string,
  actorUserId: string,
  resultMessage: string,
  resultAttachments?: TaskAttachment[],
) {
  return apiPatch<InterDeptRequest>(`/inter-dept-requests/${id}/deliver`, {
    actorUserId,
    resultMessage,
    resultAttachments,
  });
}

export function cancelInterDeptRequest(id: string, actorUserId: string) {
  return apiPatch<InterDeptRequest>(`/inter-dept-requests/${id}/cancel`, {
    actorUserId,
  });
}

export async function filesToRequestAttachments(
  files: File[],
  maxSizeMB: number,
): Promise<TaskAttachment[]> {
  const attachments: TaskAttachment[] = [];
  for (const file of files) {
    assertTicketAttachmentFile(file, maxSizeMB);
    attachments.push({
      fileName: file.name,
      url: await readFileAsDataUrl(file),
    });
  }
  return attachments;
}
