import { apiGet, apiPatch } from "@/lib/api";
import type { TicketStatus } from "@/lib/tickets";

export type NotificationType =
  | "TICKET_OPENED"
  | "TICKET_CLOSED"
  | "TICKET_REOPENED"
  | "QUEUE_UPDATED"
  | "QUEUE_NEXT"
  | "TICKET_IN_PROGRESS"
  | "TICKET_RESOLVED"
  | "LEAVE_SUBMITTED"
  | "LEAVE_PENDING_HR"
  | "LEAVE_HOD_APPROVED"
  | "LEAVE_HR_APPROVED"
  | "LEAVE_REJECTED"
  | "TASK_ASSIGNED"
  | "TASK_COMPLETED"
  | "TASK_REVIEWED"
  | "TASK_CANCELLED"
  | "TASK_REASSIGNED"
  | "TASK_COMMENT"
  | "TASK_UPDATED"
  | "INTER_DEPT_REQUESTED"
  | "INTER_DEPT_ASSIGNED"
  | "INTER_DEPT_COMPLETED"
  | "INTER_DEPT_DELIVERED"
  | "INTER_DEPT_CANCELLED"
  | "PROCUREMENT_CREATED"
  | "PROCUREMENT_SENT_TO_DI"
  | "PROCUREMENT_VERIFIED"
  | "PROCUREMENT_PENDING_COO"
  | "PROCUREMENT_COO_APPROVED"
  | "PROCUREMENT_COO_REJECTED"
  | "PROCUREMENT_REJECTED"
  | "PROCUREMENT_PURCHASED"
  | "PROCUREMENT_HANDED_OVER"
  | "PROCUREMENT_COMMENT"
  | "ASSET_HANDOVER"
  | "ASSET_RETURN"
  | "ASSET_CLEARANCE"
  | "ASSET_WARRANTY_EXPIRING"
  | "POLICY_UPLOADED"
  | "POLICY_APPROVED"
  | "POLICY_REJECTED"
  | "ONBOARDING_SUBMITTED"
  | "ONBOARDING_CONFIRMED"
  | "ONBOARDING_ASSETS_READY"
  | "ONBOARDING_ENROLLED"
  | "OFF_DAY_WORK_SUBMITTED"
  | "OFF_DAY_WORK_APPROVED"
  | "OFF_DAY_WORK_REJECTED"
  | "ATTENDANCE_CONCERN_RAISED"
  | "ATTENDANCE_NOTE_SUBMITTED"
  | "ANNUAL_LEAVE_SUBMISSION_OPENED"
  | "ANNUAL_LEAVE_SUBMISSION_SUBMITTED"
  | "ANNUAL_LEAVE_SUBMISSION_APPROVED"
  | "ANNUAL_LEAVE_SUBMISSION_REJECTED"
  | "STAFF_REQUEST_SUBMITTED"
  | "STAFF_REQUEST_COMPLETED"
  | "RESIGNATION_SUBMITTED"
  | "HR_MEETING_REQUESTED"
  | "RESIGNATION_WITHDRAWN"
  | "RESIGNATION_CONFIRMED"
  | "RESIGNATION_WORK_HANDOVER"
  | "RESIGNATION_ADMIN_HANDOVER"
  | "RESIGNATION_IT_HANDOVER"
  | "RESIGNATION_READY"
  | "RESIGNATION_COMPLETED"
  | "HR_MEETING_CANCELLED"
  | "BOOKING_CREATED"
  | "BOOKING_CANCELLED"
  | "LIBRARY_BOOK_REQUESTED"
  | "LIBRARY_BOOK_ISSUED"
  | "LIBRARY_BOOK_DUE_REMINDER"
  | "LIBRARY_BOOK_RETURNED"
  | "LIBRARY_REQUEST_REJECTED";

export type AppNotification = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  ticketId: string | null;
  leaveRequestId: string | null;
  taskId: string | null;
  interDeptRequestId: string | null;
  procurementRequestId: string | null;
  assetDocumentId: string | null;
  assetId: string | null;
  policyDocumentId: string | null;
  onboardingCandidateId: string | null;
  staffRequestId: string | null;
  resignationRequestId: string | null;
  isRead: boolean;
  createdAt: string;
  ticket: {
    id: string;
    ticketNo: string;
    title: string;
    status: TicketStatus;
  } | null;
  procurementRequest: {
    id: string;
    title: string;
    status: string;
  } | null;
};

export type NotificationList = {
  items: AppNotification[];
  unreadCount: number;
  readCount: number;
};

export function fetchNotifications(userId: string) {
  return apiGet<NotificationList>("/notifications", { userId }, { actorUserId: userId });
}

export function markNotificationRead(id: string, userId: string) {
  return apiPatch<AppNotification>(
    `/notifications/${id}/read`,
    { userId },
    { actorUserId: userId },
  );
}

export function markAllNotificationsRead(userId: string) {
  return apiPatch<NotificationList>(
    "/notifications/read-all",
    { userId },
    { actorUserId: userId },
  );
}

export type NotificationEntityTarget = {
  ticketId?: string;
  leaveRequestId?: string;
  taskId?: string;
  interDeptRequestId?: string;
  procurementRequestId?: string;
  assetDocumentId?: string;
  assetId?: string;
  policyDocumentId?: string;
  onboardingCandidateId?: string;
  staffRequestId?: string;
  resignationRequestId?: string;
};

export function markEntityNotificationsRead(
  userId: string,
  target: NotificationEntityTarget,
) {
  return apiPatch<NotificationList>("/notifications/read-by-entity", target, {
    actorUserId: userId,
  });
}

export function clearReadNotifications(userId: string) {
  return apiPatch<NotificationList>(
    "/notifications/clear-read",
    { userId },
    { actorUserId: userId },
  );
}

export function isFeedbackNotification(type: NotificationType) {
  return type === "TICKET_RESOLVED";
}

export function isAnnualLeavePlanNotification(type: NotificationType) {
  return (
    type === "ANNUAL_LEAVE_SUBMISSION_OPENED" ||
    type === "ANNUAL_LEAVE_SUBMISSION_SUBMITTED" ||
    type === "ANNUAL_LEAVE_SUBMISSION_APPROVED" ||
    type === "ANNUAL_LEAVE_SUBMISSION_REJECTED"
  );
}

export function isLeaveNotification(type: NotificationType) {
  return (
    type === "LEAVE_SUBMITTED" ||
    type === "LEAVE_PENDING_HR" ||
    type === "LEAVE_HOD_APPROVED" ||
    type === "LEAVE_HR_APPROVED" ||
    type === "LEAVE_REJECTED" ||
    isAnnualLeavePlanNotification(type)
  );
}

export function isLeaveSubmittedNotification(type: NotificationType) {
  return type === "LEAVE_SUBMITTED";
}

export function isLeaveApprovalsNotification(type: NotificationType) {
  // HOD queue deep-link on new applications only.
  return type === "LEAVE_SUBMITTED";
}

/** Informational leave alerts for HR (approve/reject by HOD). */
export function isLeaveHrInfoNotification(type: NotificationType) {
  return type === "LEAVE_HOD_APPROVED" || type === "LEAVE_REJECTED";
}

export function isTaskNotification(type: NotificationType) {
  return (
    type === "TASK_ASSIGNED" ||
    type === "TASK_COMPLETED" ||
    type === "TASK_REVIEWED" ||
    type === "TASK_CANCELLED" ||
    type === "TASK_REASSIGNED" ||
    type === "TASK_COMMENT" ||
    type === "TASK_UPDATED"
  );
}

export function isInterDeptNotification(type: NotificationType) {
  return (
    type === "INTER_DEPT_REQUESTED" ||
    type === "INTER_DEPT_ASSIGNED" ||
    type === "INTER_DEPT_COMPLETED" ||
    type === "INTER_DEPT_DELIVERED" ||
    type === "INTER_DEPT_CANCELLED"
  );
}

export function interDeptNotificationHref(requestId: string | null | undefined) {
  if (!requestId) return "/tasks?tab=requests";
  return `/tasks?tab=requests&request=${requestId}`;
}

export function isProcurementNotification(type: NotificationType) {
  return (
    type === "PROCUREMENT_CREATED" ||
    type === "PROCUREMENT_SENT_TO_DI" ||
    type === "PROCUREMENT_VERIFIED" ||
    type === "PROCUREMENT_PENDING_COO" ||
    type === "PROCUREMENT_COO_APPROVED" ||
    type === "PROCUREMENT_COO_REJECTED" ||
    type === "PROCUREMENT_REJECTED" ||
    type === "PROCUREMENT_PURCHASED" ||
    type === "PROCUREMENT_HANDED_OVER" ||
    type === "PROCUREMENT_COMMENT"
  );
}

export function taskNotificationHref(taskId: string | null | undefined) {
  if (!taskId) return "/tasks";
  return `/tasks?id=${taskId}`;
}

export function procurementRequestHref(
  role: string | null | undefined,
  requestId: string | null | undefined,
) {
  if (role === "COO" || role === "ADMIN_LOGISTICS" || role === "DI") {
    const base = "/approvals?tab=procurement";
    if (!requestId) return base;
    return `${base}&request=${requestId}`;
  }
  // Finance HOD (and any other viewer) uses the standalone procurement page.
  const base = "/procurement";
  if (!requestId) return base;
  return `${base}?request=${requestId}`;
}

export function leaveRequestHref(leaveRequestId: string | null | undefined) {
  if (!leaveRequestId) return "/leaves";
  return `/leaves?id=${leaveRequestId}`;
}

export function leaveApprovalsHref(
  leaveRequestId: string | null | undefined,
  role?: string | null,
) {
  // COO reviews leave under Approvals → Leave.
  if (role === "COO") {
    if (!leaveRequestId) return "/approvals?tab=leave";
    return `/approvals?tab=leave&id=${leaveRequestId}`;
  }
  if (!leaveRequestId) return "/leaves/approvals";
  return `/leaves/approvals?id=${leaveRequestId}`;
}

export function isPolicyNotification(type: NotificationType) {
  return (
    type === "POLICY_UPLOADED" ||
    type === "POLICY_APPROVED" ||
    type === "POLICY_REJECTED"
  );
}

export function policyNotificationHref(
  policyDocumentId: string | null | undefined,
  role?: string | null,
) {
  if (role === "COO") {
    if (!policyDocumentId) return "/approvals?tab=policy";
    return `/approvals?tab=policy&id=${policyDocumentId}`;
  }
  if (!policyDocumentId) return "/policies";
  return `/policies?id=${policyDocumentId}`;
}

export function helpdeskTicketHref(
  ticketId: string | null | undefined,
  options?: { feedback?: boolean; focus?: number },
) {
  if (!ticketId) return "/helpdesk";
  const params = new URLSearchParams({ ticket: ticketId });
  if (options?.feedback) params.set("feedback", "1");
  if (options?.focus) params.set("focus", String(options.focus));
  return `/helpdesk?${params.toString()}`;
}

export function isAssetWarrantyNotification(type: NotificationType) {
  return type === "ASSET_WARRANTY_EXPIRING";
}

export function isOnboardingNotification(type: NotificationType) {
  return (
    type === "ONBOARDING_SUBMITTED" ||
    type === "ONBOARDING_CONFIRMED" ||
    type === "ONBOARDING_ASSETS_READY" ||
    type === "ONBOARDING_ENROLLED"
  );
}

export function onboardingNotificationHref(candidateId: string | null | undefined) {
  if (!candidateId) return "/recruitment";
  return `/recruitment?id=${candidateId}`;
}

export function isBookingNotification(type: NotificationType) {
  return type === "BOOKING_CREATED" || type === "BOOKING_CANCELLED";
}

export function isLibraryNotification(type: NotificationType) {
  return (
    type === "LIBRARY_BOOK_REQUESTED" ||
    type === "LIBRARY_BOOK_ISSUED" ||
    type === "LIBRARY_BOOK_DUE_REMINDER" ||
    type === "LIBRARY_BOOK_RETURNED" ||
    type === "LIBRARY_REQUEST_REJECTED"
  );
}

export function libraryNotificationHref(type: NotificationType) {
  if (type === "LIBRARY_BOOK_REQUESTED") {
    return "/library/manage?tab=borrow";
  }
  return "/library?tab=my-books";
}

export function isAssetDocumentNotification(type: NotificationType) {
  return (
    type === "ASSET_HANDOVER" ||
    type === "ASSET_RETURN" ||
    type === "ASSET_CLEARANCE"
  );
}

export function isStaffRequestNotification(type: NotificationType) {
  return (
    type === "STAFF_REQUEST_SUBMITTED" ||
    type === "STAFF_REQUEST_COMPLETED" ||
    type === "RESIGNATION_SUBMITTED" ||
    type === "HR_MEETING_REQUESTED" ||
    type === "HR_MEETING_CANCELLED" ||
    type === "RESIGNATION_WITHDRAWN" ||
    type === "RESIGNATION_CONFIRMED" ||
    type === "RESIGNATION_WORK_HANDOVER" ||
    type === "RESIGNATION_ADMIN_HANDOVER" ||
    type === "RESIGNATION_IT_HANDOVER" ||
    type === "RESIGNATION_READY" ||
    type === "RESIGNATION_COMPLETED"
  );
}

export function staffRequestNotificationHref(
  type: NotificationType,
  view?: string | null,
) {
  if (
    type === "STAFF_REQUEST_COMPLETED" &&
    view !== "HR"
  ) {
    return "/profile?tab=files";
  }
  if (
    type === "HR_MEETING_REQUESTED" ||
    type === "HR_MEETING_CANCELLED" ||
    type === "RESIGNATION_WITHDRAWN"
  ) {
    return "/requests";
  }
  if (
    (type === "RESIGNATION_SUBMITTED" ||
      type === "RESIGNATION_CONFIRMED" ||
      type === "RESIGNATION_WORK_HANDOVER" ||
      type === "RESIGNATION_ADMIN_HANDOVER" ||
      type === "RESIGNATION_IT_HANDOVER" ||
      type === "RESIGNATION_READY" ||
      type === "RESIGNATION_COMPLETED") &&
    (view === "HR" ||
      view === "DI" ||
      view === "ADMIN_LOGISTICS" ||
      view === "HOD" ||
      view === "COO")
  ) {
    return "/recruitment?section=offboarding";
  }
  return "/requests";
}

export function isAttendanceNotification(type: NotificationType) {
  return (
    type === "OFF_DAY_WORK_SUBMITTED" ||
    type === "OFF_DAY_WORK_APPROVED" ||
    type === "OFF_DAY_WORK_REJECTED" ||
    type === "ATTENDANCE_CONCERN_RAISED" ||
    type === "ATTENDANCE_NOTE_SUBMITTED"
  );
}

/** Extract YYYY-MM-DD from an attendance notification message and build a deep link. */
export function attendanceNotificationHref(
  message: string | null | undefined,
  focus?: number,
) {
  const params = new URLSearchParams();
  const match = message?.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (match?.[1]) params.set("date", match[1]);
  if (focus) params.set("focus", String(focus));
  const qs = params.toString();
  return qs ? `/attendance?${qs}` : "/attendance";
}

/** Warranty expiry alerts go to DI; open the IT asset drawer. */
export function assetWarrantyNotificationHref(assetId: string | null | undefined) {
  if (!assetId) return "/assets";
  return `/assets?asset=${assetId}`;
}
