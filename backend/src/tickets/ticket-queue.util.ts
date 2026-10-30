import { TicketStatus } from '@prisma/client';

export const QUEUE_STATUSES: TicketStatus[] = [
  TicketStatus.OPEN,
  TicketStatus.IN_PROGRESS,
  TicketStatus.REOPENED,
];

const COLOMBO_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const RESET_HOUR = 6;

/** Queue day starts at 06:00 Asia/Colombo (UTC+5:30). */
export function currentQueueDate(now = new Date()): Date {
  const colombo = new Date(now.getTime() + COLOMBO_OFFSET_MS);
  const hour = colombo.getUTCHours();
  const year = colombo.getUTCFullYear();
  const month = colombo.getUTCMonth();
  const day = colombo.getUTCDate();
  return new Date(Date.UTC(year, month, hour < RESET_HOUR ? day - 1 : day));
}

export function isQueuedStatus(status: TicketStatus) {
  return QUEUE_STATUSES.includes(status);
}
