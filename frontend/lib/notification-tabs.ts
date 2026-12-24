import type { DashboardView } from "@/lib/dashboard-view";
import {
  isAssetWarrantyNotification,
  isAttendanceNotification,
  isInterDeptNotification,
  isLeaveApprovalsNotification,
  isLeaveNotification,
  isOnboardingNotification,
  isPolicyNotification,
  isProcurementNotification,
  isStaffRequestNotification,
  isTaskNotification,
  type AppNotification,
} from "@/lib/notifications";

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
): string | null {
  if (isOnboardingNotification(item.type) || item.onboardingCandidateId) {
    return "/recruitment";
  }
  if (isStaffRequestNotification(item.type) || item.staffRequestId || item.resignationRequestId) {
    if ((view === "HR" || view === "DI") && item.resignationRequestId) return "/recruitment";
    return "/requests";
  }
  if (isAttendanceNotification(item.type)) return "/attendance";
  if (isTicketNotification(item)) return "/helpdesk";
  if (isTaskNotification(item.type) || item.taskId) return "/tasks";
  if (isInterDeptNotification(item.type) || item.interDeptRequestId) return "/tasks";

  if (isLeaveNotification(item.type) || item.leaveRequestId) {
    if (view === "COO") return "/approvals";
    if (view === "HR") return "/leaves/approvals";
    if ((view === "HOD" || view === "EMPLOYEE") && isLeaveApprovalsNotification(item.type)) {
      return "/leaves/approvals";
    }
    return "/leaves";
  }

  if (isPolicyNotification(item.type) || item.policyDocumentId) {
    return view === "COO" ? "/approvals" : "/policies";
  }

  if (isProcurementNotification(item.type) || item.procurementRequestId) {
    if (view === "HOD") return "/procurement";
    return "/approvals";
  }

  if (
    isAssetWarrantyNotification(item.type) ||
    item.type === "ASSET_HANDOVER" ||
    item.type === "ASSET_RETURN" ||
    item.type === "ASSET_CLEARANCE" ||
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

export function pathMatchesTab(path: string, tab: string) {
  if (tab === "/") return path === "/";
  if (tab === "/leaves") return path === "/leaves";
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
  window.localStorage.setItem(`${TAB_BELL_SEEN_PREFIX}${userId}`, JSON.stringify(seen));
}
