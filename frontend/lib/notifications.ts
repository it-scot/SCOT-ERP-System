import { apiGet, apiPatch } from "@/lib/api";
import type { TicketStatus } from "@/lib/tickets";

export type NotificationType =
  | "TICKET_OPENED"
  | "TICKET_CLOSED"
  | "TICKET_REOPENED"
  | "QUEUE_UPDATED"
  | "QUEUE_NEXT"
  | "TICKET_IN_PROGRESS"
  | "TICKET_RESOLVED";

export type AppNotification = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  ticketId: string | null;
  isRead: boolean;
  createdAt: string;
  ticket: {
    id: string;
    ticketNo: string;
    title: string;
    status: TicketStatus;
  } | null;
};

export type NotificationList = {
  items: AppNotification[];
  unreadCount: number;
  readCount: number;
};

export function fetchNotifications(userId: string) {
  return apiGet<NotificationList>("/notifications", { userId });
}

export function markNotificationRead(id: string, userId: string) {
  return apiPatch<AppNotification>(`/notifications/${id}/read`, { userId });
}

export function markAllNotificationsRead(userId: string) {
  return apiPatch<NotificationList>("/notifications/read-all", { userId });
}

export function clearReadNotifications(userId: string) {
  return apiPatch<NotificationList>("/notifications/clear-read", { userId });
}

export function isFeedbackNotification(type: NotificationType) {
  return type === "TICKET_RESOLVED";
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
