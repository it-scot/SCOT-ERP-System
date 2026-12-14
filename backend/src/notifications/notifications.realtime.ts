import { NotificationType } from '@prisma/client';

/** In-app events pushed on `notification.created`. Other types stay on the poll. */
const REALTIME_NOTIFICATION_TYPES = new Set<NotificationType>([
  NotificationType.TICKET_OPENED,
  NotificationType.TICKET_IN_PROGRESS,
  NotificationType.TICKET_RESOLVED,
  NotificationType.TICKET_CLOSED,
  NotificationType.TICKET_REOPENED,
  NotificationType.LEAVE_HOD_APPROVED,
  NotificationType.LEAVE_HR_APPROVED,
  NotificationType.LEAVE_REJECTED,
  NotificationType.ASSET_HANDOVER,
  NotificationType.ASSET_RETURN,
  NotificationType.ASSET_CLEARANCE,
]);

export function isRealtimeNotification(type: NotificationType): boolean {
  return REALTIME_NOTIFICATION_TYPES.has(type);
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}
