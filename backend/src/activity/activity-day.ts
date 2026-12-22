/** Today's calendar day in Asia/Colombo as YYYY-MM-DD. */
export function colomboToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function dateOnly(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

export function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export type ActivityKind =
  | 'leave'
  | 'ticket'
  | 'booking'
  | 'task'
  | 'other';

export function classifyActivityPath(url: string | undefined): ActivityKind {
  const path = (url ?? '').split('?')[0] ?? '';
  if (/\/leaves(\/|$)/.test(path)) return 'leave';
  if (/\/tickets(\/|$)/.test(path)) return 'ticket';
  if (/\/bookings(\/|$)/.test(path)) return 'booking';
  if (/\/tasks(\/|$)/.test(path) || /\/inter-dept-requests(\/|$)/.test(path)) {
    return 'task';
  }
  return 'other';
}

export function dominantActivityType(counts: {
  visits: number;
  leaveActions: number;
  ticketActions: number;
  bookingActions: number;
  taskActions: number;
  otherActions: number;
}): ActivityKind | 'visit' | 'mixed' {
  const ranked: Array<[ActivityKind | 'visit', number]> = [
    ['visit', counts.visits],
    ['leave', counts.leaveActions],
    ['ticket', counts.ticketActions],
    ['booking', counts.bookingActions],
    ['task', counts.taskActions],
    ['other', counts.otherActions],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  const second = ranked[1];
  if (!top || top[1] === 0) return 'visit';
  if (second && second[1] > 0 && second[1] >= top[1] * 0.7) return 'mixed';
  return top[0];
}

export function activityScore(visits: number, actions: number) {
  return visits + actions * 2;
}

export const VISIT_DAILY_CAP = 24;
