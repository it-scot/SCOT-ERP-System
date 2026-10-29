import { apiGet, apiPatch } from "@/lib/api";
import type { TicketStatus } from "@/lib/tickets";

export type NotificationType = "TICKET_OPENED" | "TICKET_CLOSED" | "TICKET_REOPENED";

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
