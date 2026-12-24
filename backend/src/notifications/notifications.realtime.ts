import { NotificationType } from '@prisma/client';

/** Push all in-app notification types live on `notification.created`. */
export function isRealtimeNotification(_type: NotificationType): boolean {
  return true;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}
