import { apiGet, apiPatch } from "@/lib/api";
import type { TicketStatus } from "@/lib/tickets";

export type NotificationType =
  | "TICKET_OPENED"
  | "TICKET_ASSIGNED"
  | "TICKET_MESSAGE"
  | "TICKET_CLOSED"
  | "TICKET_REOPENED"
  | "QUEUE_UPDATED"
  | "QUEUE_NEXT"
  | "TICKET_IN_PROGRESS"
  | "TICKET_RESOLVED"
  | "LEAVE_SUBMITTED"
  | "LEAVE_CANCELLED"
  | "LEAVE_PENDING_HR"
  | "LEAVE_HOD_APPROVED"
  | "LEAVE_HR_APPROVED"
  | "LEAVE_REJECTED"
  | "COMP_OFF_GRANTED"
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
  | "ASSET_ASSIGNED"
  | "ASSET_HANDOVER"
  | "ASSET_RETURN"
  | "ASSET_CLEARANCE"
  | "ASSET_REPAIR_UPDATED"
  | "ASSET_WARRANTY_EXPIRING"
  | "POLICY_UPLOADED"
  | "POLICY_APPROVED"
  | "POLICY_REJECTED"
  | "ONBOARDING_SUBMITTED"
  | "ONBOARDING_CONFIRMED"
  | "ONBOARDING_UPDATED"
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
  | "ANNUAL_LEAVE_QUARTER_REMINDER"
  | "ANNUAL_LEAVE_CHANGE_REQUESTED"
  | "ANNUAL_LEAVE_CHANGE_APPROVED"
  | "ANNUAL_LEAVE_CHANGE_REJECTED"
  | "STAFF_REQUEST_SUBMITTED"
  | "STAFF_REQUEST_COMPLETED"
  | "LETTER_UPLOADED"
  | "SALARY_SLIP_UPLOADED"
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
  | "LIBRARY_REQUEST_CANCELLED"
  | "LIBRARY_BOOK_ISSUED"
  | "LIBRARY_BOOK_DUE_REMINDER"
  | "LIBRARY_BOOK_OVERDUE"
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
  types?: NotificationType[];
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
    type === "ANNUAL_LEAVE_SUBMISSION_REJECTED" ||
    type === "ANNUAL_LEAVE_QUARTER_REMINDER" ||
    type === "ANNUAL_LEAVE_CHANGE_REQUESTED" ||
    type === "ANNUAL_LEAVE_CHANGE_APPROVED" ||
    type === "ANNUAL_LEAVE_CHANGE_REJECTED"
  );
}

export function isLeaveNotification(type: NotificationType) {
  return (
    type === "LEAVE_SUBMITTED" ||
    type === "LEAVE_CANCELLED" ||
    type === "LEAVE_PENDING_HR" ||
    type === "LEAVE_HOD_APPROVED" ||
    type === "LEAVE_HR_APPROVED" ||
    type === "LEAVE_REJECTED" ||
    type === "COMP_OFF_GRANTED" ||
    isAnnualLeavePlanNotification(type)
  );
}

export function isLeaveSubmittedNotification(type: NotificationType) {
  return type === "LEAVE_SUBMITTED";
}

export function isLeaveApprovalsNotification(type: NotificationType) {
  // HOD/COO queue deep-link on new applications or cancellations.
  return type === "LEAVE_SUBMITTED" || type === "LEAVE_CANCELLED";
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
    type === "ONBOARDING_UPDATED" ||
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

export function bookingNotificationHref(message: string | null | undefined) {
  const iso = message?.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
  if (iso) return `/bookings?date=${iso}`;
  return "/bookings";
}

export function isLibraryNotification(type: NotificationType) {
  return (
    type === "LIBRARY_BOOK_REQUESTED" ||
    type === "LIBRARY_REQUEST_CANCELLED" ||
    type === "LIBRARY_BOOK_ISSUED" ||
    type === "LIBRARY_BOOK_DUE_REMINDER" ||
    type === "LIBRARY_BOOK_OVERDUE" ||
    type === "LIBRARY_BOOK_RETURNED" ||
    type === "LIBRARY_REQUEST_REJECTED"
  );
}

export function isLibrarianAlertNotification(item: Pick<AppNotification, "type" | "title">) {
  if (
    item.type === "LIBRARY_BOOK_REQUESTED" ||
    item.type === "LIBRARY_REQUEST_CANCELLED"
  ) {
    return true;
  }
  if (
    item.type === "LIBRARY_BOOK_OVERDUE" &&
    item.title.toLowerCase().includes("alert")
  ) {
    return true;
  }
  return false;
}

export function libraryNotificationHref(
  type: NotificationType,
  title?: string | null,
) {
  if (isLibrarianAlertNotification({ type, title: title ?? "" })) {
    return "/library/manage?tab=borrow";
  }
  return "/library?tab=my-books";
}

export function isAssetDocumentNotification(type: NotificationType) {
  return (
    type === "ASSET_ASSIGNED" ||
    type === "ASSET_HANDOVER" ||
    type === "ASSET_RETURN" ||
    type === "ASSET_CLEARANCE" ||
    type === "ASSET_REPAIR_UPDATED"
  );
}

export function isProfileDocumentNotification(type: NotificationType) {
  return type === "LETTER_UPLOADED" || type === "SALARY_SLIP_UPLOADED";
}

export function profileDocumentNotificationHref(type: NotificationType) {
  if (type === "LETTER_UPLOADED") return "/profile?tab=letters";
  return "/profile?tab=files";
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

const OFFBOARDING_OFFICER_VIEWS = new Set([
  "HR",
  "DI",
  "ADMIN_LOGISTICS",
  "HOD",
  "COO",
  "CFO",
]);

export function staffRequestNotificationHref(
  type: NotificationType,
  view?: string | null,
  resignationRequestId?: string | null,
) {
  if (type === "STAFF_REQUEST_COMPLETED" && view !== "HR") {
    return "/profile?tab=files";
  }
  if (type === "HR_MEETING_REQUESTED" || type === "HR_MEETING_CANCELLED") {
    return view === "HR" ? "/?calendar=1" : "/requests";
  }
  if (
    type === "RESIGNATION_SUBMITTED" ||
    type === "RESIGNATION_WITHDRAWN" ||
    type === "RESIGNATION_CONFIRMED" ||
    type === "RESIGNATION_WORK_HANDOVER" ||
    type === "RESIGNATION_ADMIN_HANDOVER" ||
    type === "RESIGNATION_IT_HANDOVER" ||
    type === "RESIGNATION_READY" ||
    type === "RESIGNATION_COMPLETED"
  ) {
    if (view && OFFBOARDING_OFFICER_VIEWS.has(view)) {
      return resignationRequestId
        ? `/recruitment?section=offboarding&id=${encodeURIComponent(resignationRequestId)}`
        : "/recruitment?section=offboarding";
    }
    return "/requests";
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
  type?: NotificationType,
) {
  const params = new URLSearchParams();
  const match = message?.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (match?.[1]) params.set("date", match[1]);
  if (focus) params.set("focus", String(focus));
  const qs = params.toString();
  const hash =
    type && type.startsWith("OFF_DAY_WORK_") ? "#off-day-holiday-work" : "";
  return qs ? `/attendance?${qs}${hash}` : `/attendance${hash}`;
}

/** Warranty expiry alerts go to DI; open the IT asset drawer. */
export function assetWarrantyNotificationHref(assetId: string | null | undefined) {
  if (!assetId) return "/assets";
  return `/assets?asset=${assetId}`;
}

export type NotificationIconKey =
  | "bell"
  | "book"
  | "ticket"
  | "message"
  | "calendar"
  | "check-square"
  | "arrows"
  | "shopping"
  | "laptop"
  | "wrench"
  | "shield"
  | "file-text"
  | "user-plus"
  | "user-minus"
  | "clock"
  | "mail"
  | "receipt"
  | "building";

export type NotificationBadgeTone =
  | "urgent"
  | "warning"
  | "success"
  | "danger"
  | "info"
  | "neutral";

export type NotificationBadgeMeta = {
  moduleTag: string;
  statusTag?: string;
  tone: NotificationBadgeTone;
  icon: NotificationIconKey;
};

/**
 * Exhaustive metadata registry for all 84 NotificationType values so EVERY
 * notification in the bell has a clear module tag, status/urgency pill, and icon.
 */
export function getNotificationBadgeMeta(
  item: Pick<AppNotification, "type" | "title">,
): NotificationBadgeMeta {
  const urgentTitle = item.title.toUpperCase().startsWith("URGENT");
  switch (item.type) {
    // ── Library ──
    case "LIBRARY_BOOK_DUE_REMINDER":
      return {
        moduleTag: "Library",
        statusTag: "Due Tomorrow",
        tone: "warning",
        icon: "bell",
      };
    case "LIBRARY_BOOK_OVERDUE":
      return {
        moduleTag: "Library",
        statusTag: "Overdue",
        tone: "danger",
        icon: "bell",
      };
    case "LIBRARY_BOOK_REQUESTED":
      return {
        moduleTag: "Library",
        statusTag: "New Request",
        tone: "warning",
        icon: "book",
      };
    case "LIBRARY_BOOK_ISSUED":
      return {
        moduleTag: "Library",
        statusTag: "Issued",
        tone: "success",
        icon: "book",
      };
    case "LIBRARY_BOOK_RETURNED":
      return {
        moduleTag: "Library",
        statusTag: "Returned",
        tone: "neutral",
        icon: "book",
      };
    case "LIBRARY_REQUEST_REJECTED":
      return {
        moduleTag: "Library",
        statusTag: "Declined",
        tone: "danger",
        icon: "book",
      };
    case "LIBRARY_REQUEST_CANCELLED":
      return {
        moduleTag: "Library",
        statusTag: "Cancelled",
        tone: "neutral",
        icon: "book",
      };

    // ── Helpdesk & Queue ──
    case "TICKET_OPENED":
      return { moduleTag: "Helpdesk", statusTag: "New Ticket", tone: "info", icon: "ticket" };
    case "TICKET_ASSIGNED":
      return { moduleTag: "Helpdesk", statusTag: "Assigned", tone: "warning", icon: "ticket" };
    case "TICKET_MESSAGE":
      return { moduleTag: "Helpdesk", statusTag: "New Reply", tone: "info", icon: "message" };
    case "TICKET_IN_PROGRESS":
      return { moduleTag: "Helpdesk", statusTag: "In Progress", tone: "info", icon: "ticket" };
    case "TICKET_RESOLVED":
      return { moduleTag: "Helpdesk", statusTag: "Feedback Needed", tone: "success", icon: "ticket" };
    case "TICKET_CLOSED":
      return { moduleTag: "Helpdesk", statusTag: "Closed", tone: "neutral", icon: "ticket" };
    case "TICKET_REOPENED":
      return { moduleTag: "Helpdesk", statusTag: "Reopened", tone: "danger", icon: "ticket" };
    case "QUEUE_NEXT":
      return { moduleTag: "IT Queue", statusTag: "Your Turn", tone: "urgent", icon: "bell" };
    case "QUEUE_UPDATED":
      return { moduleTag: "IT Queue", statusTag: "Queue Update", tone: "info", icon: "ticket" };

    // ── Leave & Annual Leave ──
    case "LEAVE_SUBMITTED":
    case "LEAVE_PENDING_HR":
      return { moduleTag: "Leave", statusTag: "Action Needed", tone: "warning", icon: "calendar" };
    case "LEAVE_HOD_APPROVED":
    case "LEAVE_HR_APPROVED":
      return { moduleTag: "Leave", statusTag: "Approved", tone: "success", icon: "calendar" };
    case "LEAVE_REJECTED":
      return { moduleTag: "Leave", statusTag: "Rejected", tone: "danger", icon: "calendar" };
    case "LEAVE_CANCELLED":
      return { moduleTag: "Leave", statusTag: "Cancelled", tone: "neutral", icon: "calendar" };
    case "COMP_OFF_GRANTED":
      return { moduleTag: "Leave", statusTag: "Comp-Off", tone: "success", icon: "calendar" };
    case "ANNUAL_LEAVE_SUBMISSION_OPENED":
      return {
        moduleTag: "Annual Leave",
        statusTag: item.title.toLowerCase().includes("closed") ? "Closed" : "Open",
        tone: item.title.toLowerCase().includes("closed") ? "neutral" : "info",
        icon: "calendar",
      };
    case "ANNUAL_LEAVE_SUBMISSION_SUBMITTED":
      return { moduleTag: "Annual Leave", statusTag: "Submitted", tone: "warning", icon: "calendar" };
    case "ANNUAL_LEAVE_SUBMISSION_APPROVED":
      return { moduleTag: "Annual Leave", statusTag: "Approved", tone: "success", icon: "calendar" };
    case "ANNUAL_LEAVE_SUBMISSION_REJECTED":
      return { moduleTag: "Annual Leave", statusTag: "Revision Needed", tone: "danger", icon: "calendar" };
    case "ANNUAL_LEAVE_QUARTER_REMINDER":
      return { moduleTag: "Annual Leave", statusTag: "Action Needed", tone: "warning", icon: "calendar" };
    case "ANNUAL_LEAVE_CHANGE_REQUESTED":
      return { moduleTag: "Annual Leave", statusTag: "Change Request", tone: "warning", icon: "calendar" };
    case "ANNUAL_LEAVE_CHANGE_APPROVED":
      return { moduleTag: "Annual Leave", statusTag: "Change Approved", tone: "success", icon: "calendar" };
    case "ANNUAL_LEAVE_CHANGE_REJECTED":
      return { moduleTag: "Annual Leave", statusTag: "Change Rejected", tone: "danger", icon: "calendar" };

    // ── Tasks ──
    case "TASK_ASSIGNED":
      return { moduleTag: "Tasks", statusTag: "Assigned", tone: "info", icon: "check-square" };
    case "TASK_REASSIGNED":
      return { moduleTag: "Tasks", statusTag: "Reassigned", tone: "warning", icon: "check-square" };
    case "TASK_COMPLETED":
      return { moduleTag: "Tasks", statusTag: "Completed", tone: "success", icon: "check-square" };
    case "TASK_REVIEWED":
      return { moduleTag: "Tasks", statusTag: "Reviewed", tone: "success", icon: "check-square" };
    case "TASK_CANCELLED":
      return { moduleTag: "Tasks", statusTag: "Cancelled", tone: "neutral", icon: "check-square" };
    case "TASK_COMMENT":
      return { moduleTag: "Tasks", statusTag: "Comment", tone: "info", icon: "message" };
    case "TASK_UPDATED":
      return { moduleTag: "Tasks", statusTag: "Updated", tone: "info", icon: "check-square" };

    // ── Inter-Department Requests ──
    case "INTER_DEPT_REQUESTED":
      return { moduleTag: "Inter-Dept", statusTag: "Action Needed", tone: "warning", icon: "arrows" };
    case "INTER_DEPT_ASSIGNED":
      return { moduleTag: "Inter-Dept", statusTag: "Assigned", tone: "info", icon: "arrows" };
    case "INTER_DEPT_COMPLETED":
      return { moduleTag: "Inter-Dept", statusTag: "Completed", tone: "success", icon: "arrows" };
    case "INTER_DEPT_DELIVERED":
      return { moduleTag: "Inter-Dept", statusTag: "Delivered", tone: "success", icon: "arrows" };
    case "INTER_DEPT_CANCELLED":
      return { moduleTag: "Inter-Dept", statusTag: "Cancelled", tone: "neutral", icon: "arrows" };

    // ── Procurement ──
    case "PROCUREMENT_CREATED":
      return { moduleTag: "Procurement", statusTag: "New Request", tone: "info", icon: "shopping" };
    case "PROCUREMENT_SENT_TO_DI":
      return { moduleTag: "Procurement", statusTag: "Review Needed", tone: "warning", icon: "shopping" };
    case "PROCUREMENT_VERIFIED":
      return { moduleTag: "Procurement", statusTag: "Verified", tone: "info", icon: "shopping" };
    case "PROCUREMENT_PENDING_COO":
      return { moduleTag: "Procurement", statusTag: "COO Approval", tone: "warning", icon: "shopping" };
    case "PROCUREMENT_COO_APPROVED":
      return { moduleTag: "Procurement", statusTag: "Approved", tone: "success", icon: "shopping" };
    case "PROCUREMENT_COO_REJECTED":
    case "PROCUREMENT_REJECTED":
      return { moduleTag: "Procurement", statusTag: "Rejected", tone: "danger", icon: "shopping" };
    case "PROCUREMENT_PURCHASED":
      return { moduleTag: "Procurement", statusTag: "Purchased", tone: "success", icon: "shopping" };
    case "PROCUREMENT_HANDED_OVER":
      return { moduleTag: "Procurement", statusTag: "Handed Over", tone: "success", icon: "shopping" };
    case "PROCUREMENT_COMMENT":
      return { moduleTag: "Procurement", statusTag: "Comment", tone: "info", icon: "message" };

    // ── Assets & Repairs ──
    case "ASSET_ASSIGNED":
      return { moduleTag: "Assets", statusTag: "Assigned", tone: "info", icon: "laptop" };
    case "ASSET_HANDOVER":
      return { moduleTag: "Assets", statusTag: "Handover", tone: "info", icon: "laptop" };
    case "ASSET_RETURN":
      return { moduleTag: "Assets", statusTag: "Returned", tone: "neutral", icon: "laptop" };
    case "ASSET_CLEARANCE":
      return { moduleTag: "Assets", statusTag: "Clearance", tone: "success", icon: "laptop" };
    case "ASSET_REPAIR_UPDATED":
      return { moduleTag: "Assets", statusTag: "Repair Update", tone: "warning", icon: "wrench" };
    case "ASSET_WARRANTY_EXPIRING":
      return { moduleTag: "Warranty", statusTag: "Expiring Soon", tone: "urgent", icon: "shield" };

    // ── Policies ──
    case "POLICY_UPLOADED":
      return { moduleTag: "Policy", statusTag: "Approval Needed", tone: "warning", icon: "file-text" };
    case "POLICY_APPROVED":
      return { moduleTag: "Policy", statusTag: "Published", tone: "success", icon: "file-text" };
    case "POLICY_REJECTED":
      return { moduleTag: "Policy", statusTag: "Rejected", tone: "danger", icon: "file-text" };

    // ── Onboarding ──
    case "ONBOARDING_SUBMITTED":
      return { moduleTag: "Onboarding", statusTag: "Form Submitted", tone: "warning", icon: "user-plus" };
    case "ONBOARDING_CONFIRMED":
      return {
        moduleTag: "Onboarding",
        statusTag: urgentTitle ? "Urgent" : "Action Needed",
        tone: urgentTitle ? "urgent" : "warning",
        icon: "user-plus",
      };
    case "ONBOARDING_UPDATED":
      return { moduleTag: "Onboarding", statusTag: "Updated", tone: "warning", icon: "user-plus" };
    case "ONBOARDING_ASSETS_READY":
      return { moduleTag: "Onboarding", statusTag: "Assets Ready", tone: "success", icon: "user-plus" };
    case "ONBOARDING_ENROLLED":
      return { moduleTag: "Onboarding", statusTag: "Enrolled", tone: "success", icon: "user-plus" };

    // ── Attendance & Off-Day Work ──
    case "OFF_DAY_WORK_SUBMITTED":
      return { moduleTag: "Attendance", statusTag: "Off-Day Request", tone: "warning", icon: "clock" };
    case "OFF_DAY_WORK_APPROVED":
      return { moduleTag: "Attendance", statusTag: "Approved", tone: "success", icon: "clock" };
    case "OFF_DAY_WORK_REJECTED":
      return { moduleTag: "Attendance", statusTag: "Rejected", tone: "danger", icon: "clock" };
    case "ATTENDANCE_CONCERN_RAISED":
      return { moduleTag: "Attendance", statusTag: "Action Required", tone: "urgent", icon: "clock" };
    case "ATTENDANCE_NOTE_SUBMITTED":
      return { moduleTag: "Attendance", statusTag: "Note Submitted", tone: "info", icon: "clock" };

    // ── Staff Requests, Letters, Salary Slips & HR Meetings ──
    case "STAFF_REQUEST_SUBMITTED":
      return { moduleTag: "Requests", statusTag: "New Request", tone: "warning", icon: "file-text" };
    case "STAFF_REQUEST_COMPLETED":
      return { moduleTag: "Requests", statusTag: "Ready", tone: "success", icon: "file-text" };
    case "LETTER_UPLOADED":
      return { moduleTag: "Letters", statusTag: "New Letter", tone: "info", icon: "mail" };
    case "SALARY_SLIP_UPLOADED":
      return { moduleTag: "Payroll", statusTag: "Salary Slip", tone: "success", icon: "receipt" };
    case "HR_MEETING_REQUESTED":
      return { moduleTag: "HR Meeting", statusTag: "Scheduled", tone: "info", icon: "calendar" };
    case "HR_MEETING_CANCELLED":
      return { moduleTag: "HR Meeting", statusTag: "Cancelled", tone: "danger", icon: "calendar" };

    // ── Resignation / Offboarding ──
    case "RESIGNATION_SUBMITTED":
      return { moduleTag: "Offboarding", statusTag: "Submitted", tone: "urgent", icon: "user-minus" };
    case "RESIGNATION_WITHDRAWN":
      return { moduleTag: "Offboarding", statusTag: "Withdrawn", tone: "neutral", icon: "user-minus" };
    case "RESIGNATION_CONFIRMED":
      return { moduleTag: "Offboarding", statusTag: "Confirmed", tone: "urgent", icon: "user-minus" };
    case "RESIGNATION_WORK_HANDOVER":
      return { moduleTag: "Offboarding", statusTag: "Work Handover", tone: "warning", icon: "user-minus" };
    case "RESIGNATION_ADMIN_HANDOVER":
      return { moduleTag: "Offboarding", statusTag: "Admin Handover", tone: "warning", icon: "user-minus" };
    case "RESIGNATION_IT_HANDOVER":
      return { moduleTag: "Offboarding", statusTag: "IT Handover", tone: "warning", icon: "user-minus" };
    case "RESIGNATION_READY":
      return { moduleTag: "Offboarding", statusTag: "Ready for HR", tone: "success", icon: "user-minus" };
    case "RESIGNATION_COMPLETED":
      return { moduleTag: "Offboarding", statusTag: "Completed", tone: "neutral", icon: "user-minus" };

    // ── Bookings ──
    case "BOOKING_CREATED":
      return { moduleTag: "Bookings", statusTag: "Confirmed", tone: "info", icon: "building" };
    case "BOOKING_CANCELLED":
      return { moduleTag: "Bookings", statusTag: "Cancelled", tone: "danger", icon: "building" };

    default:
      return { moduleTag: "Update", tone: "neutral", icon: "bell" };
  }
}
