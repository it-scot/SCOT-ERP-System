import type { DashboardView } from "@/lib/dashboard-view";
import {
  isAnnualLeavePlanNotification,
  isAssetDocumentNotification,
  isAssetWarrantyNotification,
  isAttendanceNotification,
  isBookingNotification,
  isInterDeptNotification,
  isLeaveApprovalsNotification,
  isLeaveNotification,
  isLibrarianAlertNotification,
  isLibraryNotification,
  isOnboardingNotification,
  isPolicyNotification,
  isProcurementNotification,
  isProfileDocumentNotification,
  isStaffRequestNotification,
  isTaskNotification,
  staffRequestNotificationHref,
  type AppNotification,
} from "@/lib/notifications";

export type TabBellOptions = {
  hasTeam?: boolean;
  isFinanceHod?: boolean;
  isCfo?: boolean;
};

export type NotificationSubTabKey =
  | "approvals:leave"
  | "approvals:policy"
  | "approvals:procurement"
  | "leaves-approvals:register"
  | "leaves-approvals:annual"
  | "tasks:tasks"
  | "tasks:requests"
  | "recruitment:onboarding"
  | "recruitment:offboarding"
  | "library:my-books"
  | "library-manage:borrow"
  | "profile:files"
  | "profile:assets"
  | "profile:letters";

function isTicketNotification(item: AppNotification) {
  return (
    Boolean(item.ticketId) ||
    item.type.startsWith("TICKET_") ||
    item.type.startsWith("QUEUE_")
  );
}

/** Sidebar route that should show this notification's tab bell. */
export function notificationTabPath(
  item: AppNotification,
  view: DashboardView,
  options?: TabBellOptions,
): string | null {
  if (isOnboardingNotification(item.type) || item.onboardingCandidateId) {
    if (
      view === "HR" ||
      view === "DI" ||
      view === "ADMIN_LOGISTICS" ||
      view === "HOD" ||
      view === "COO"
    ) {
      return "/recruitment";
    }
    return "/requests";
  }
  if (isBookingNotification(item.type)) {
    return "/bookings";
  }
  if (isLibraryNotification(item.type)) {
    if (isLibrarianAlertNotification(item)) {
      return "/library/manage";
    }
    return "/library";
  }
  if (isProfileDocumentNotification(item.type)) {
    return "/profile";
  }
  if (isStaffRequestNotification(item.type) || item.staffRequestId || item.resignationRequestId) {
    const href = staffRequestNotificationHref(item.type, view, item.resignationRequestId);
    return href.split("?")[0] ?? href;
  }
  if (isAttendanceNotification(item.type)) {
    if (view === "ADMIN_LOGISTICS") return "/";
    return "/attendance";
  }
  if (isTicketNotification(item)) return "/helpdesk";
  if (isTaskNotification(item.type) || item.taskId) {
    if (view === "EMPLOYEE" || view === "HOD" || view === "COO") return "/tasks";
    return "/";
  }
  if (isInterDeptNotification(item.type) || item.interDeptRequestId) {
    if (view === "EMPLOYEE" || view === "HOD" || view === "COO") return "/tasks";
    return "/";
  }

  if (isLeaveNotification(item.type) || item.leaveRequestId) {
    const isTeamAnnualAlert =
      isAnnualLeavePlanNotification(item.type) &&
      item.title.startsWith("Team ");
    if (view === "COO") {
      return isLeaveApprovalsNotification(item.type) || isTeamAnnualAlert
        ? "/approvals"
        : "/leaves";
    }
    if (view === "HR") return "/leaves/approvals";
    if (view === "HOD") {
      return isLeaveApprovalsNotification(item.type) || isTeamAnnualAlert
        ? "/leaves/approvals"
        : "/leaves";
    }
    if (view === "EMPLOYEE") {
      if (
        (isLeaveApprovalsNotification(item.type) || isTeamAnnualAlert) &&
        options?.hasTeam !== false
      ) {
        return "/leaves/approvals";
      }
      return "/leaves";
    }
    return "/";
  }

  if (isPolicyNotification(item.type) || item.policyDocumentId) {
    return view === "COO" ? "/approvals" : "/policies";
  }

  if (isProcurementNotification(item.type) || item.procurementRequestId) {
    if (view === "COO" || view === "ADMIN_LOGISTICS" || view === "DI") {
      return "/approvals";
    }
    if (view === "HOD" || view === "EMPLOYEE") {
      return options?.isFinanceHod === false && !options?.isCfo ? "/" : "/procurement";
    }
    return "/";
  }

  if (
    isAssetWarrantyNotification(item.type) ||
    isAssetDocumentNotification(item.type) ||
    item.assetId ||
    item.assetDocumentId
  ) {
    if (view === "DI") return "/assets";
    if (view === "ADMIN_LOGISTICS") return "/inventory";
    if (view === "COO") return "/my-assets";
    if (view === "HR") return "/staff";
    return "/profile";
  }

  return null;
}

/** Optional sub-tab identifier inside multi-tab workspace screens. */
export function notificationSubTabKey(
  item: AppNotification,
  view: DashboardView,
): NotificationSubTabKey | null {
  if (view === "COO") {
    const isTeamAnnualAlert =
      isAnnualLeavePlanNotification(item.type) &&
      item.title.startsWith("Team ");
    if (isLeaveApprovalsNotification(item.type) || isTeamAnnualAlert) {
      return "approvals:leave";
    }
    if (isPolicyNotification(item.type) || item.policyDocumentId) {
      return "approvals:policy";
    }
    if (isProcurementNotification(item.type) || item.procurementRequestId) {
      return "approvals:procurement";
    }
  }

  if (view === "HR") {
    if (isAnnualLeavePlanNotification(item.type)) {
      return "leaves-approvals:annual";
    }
    if (isLeaveNotification(item.type) || item.leaveRequestId) {
      return "leaves-approvals:register";
    }
  }

  if (view === "HOD" || view === "EMPLOYEE") {
    if (
      isAnnualLeavePlanNotification(item.type) &&
      item.title.startsWith("Team ")
    ) {
      return "leaves-approvals:annual";
    }
    if (isLeaveApprovalsNotification(item.type)) {
      return "leaves-approvals:register";
    }
  }

  if (view === "EMPLOYEE" || view === "HOD" || view === "COO") {
    if (isInterDeptNotification(item.type) || item.interDeptRequestId) {
      return "tasks:requests";
    }
    if (isTaskNotification(item.type) || item.taskId) {
      return "tasks:tasks";
    }
  }

  if (
    view === "HR" ||
    view === "DI" ||
    view === "ADMIN_LOGISTICS" ||
    view === "HOD" ||
    view === "COO"
  ) {
    if (isOnboardingNotification(item.type) || item.onboardingCandidateId) {
      return "recruitment:onboarding";
    }
    if (item.resignationRequestId || item.type.startsWith("RESIGNATION_")) {
      return "recruitment:offboarding";
    }
  }

  if (isLibraryNotification(item.type)) {
    if (isLibrarianAlertNotification(item)) {
      return "library-manage:borrow";
    }
    return "library:my-books";
  }

  if (item.type === "LETTER_UPLOADED") {
    return "profile:letters";
  }
  if (
    item.type === "SALARY_SLIP_UPLOADED" ||
    (item.type === "STAFF_REQUEST_COMPLETED" && view !== "HR")
  ) {
    return "profile:files";
  }
  if (
    (isAssetDocumentNotification(item.type) || item.assetDocumentId || item.assetId) &&
    view !== "DI" &&
    view !== "ADMIN_LOGISTICS" &&
    view !== "HR" &&
    view !== "COO"
  ) {
    return "profile:assets";
  }

  return null;
}

export function pathMatchesTab(path: string, tab: string) {
  if (tab === "/") return path === "/";
  if (tab === "/leaves") return path === "/leaves";
  if (tab === "/library") return path === "/library";
  return path === tab || path.startsWith(`${tab}/`);
}

export const TAB_BELL_SEEN_PREFIX = "scot-tab-bell-seen:";

export function readSeenTabNotifications(userId: string): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${TAB_BELL_SEEN_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const next: Record<string, string[]> = {};
    for (const [tab, ids] of Object.entries(parsed)) {
      if (Array.isArray(ids)) {
        next[tab] = ids.filter((id): id is string => typeof id === "string");
      }
    }
    return next;
  } catch {
    return {};
  }
}

export function writeSeenTabNotifications(userId: string, seen: Record<string, string[]>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${TAB_BELL_SEEN_PREFIX}${userId}`, JSON.stringify(seen));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export function pruneSeenTabNotifications(
  seen: Record<string, string[]>,
  activeUnreadIds: Set<string>,
): Record<string, string[]> {
  const next: Record<string, string[]> = {};
  for (const [tab, ids] of Object.entries(seen)) {
    const kept = ids.filter((id) => activeUnreadIds.has(id));
    if (kept.length > 0) next[tab] = kept;
  }
  return next;
}
