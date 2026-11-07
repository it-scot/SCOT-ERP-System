/** Calendar date at 00:00:00.000 UTC (for `@db.Date` fields like work-log dates). */
export function dayStartUtc(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
}

export function dayEndExclusiveUtc(isoDate: string) {
  const start = dayStartUtc(isoDate);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

/** Asia/Colombo is UTC+5:30 — used for ticket timestamps (createdAt / closedAt). */
const COLOMBO_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * Start of a calendar day in Asia/Colombo, as a UTC Date.
 * Example: 2026-11-07 Colombo midnight → 2026-11-06T18:30:00.000Z
 */
export function dayStartColombo(isoDate: string) {
  return new Date(dayStartUtc(isoDate).getTime() - COLOMBO_OFFSET_MS);
}

export function dayEndExclusiveColombo(isoDate: string) {
  return new Date(dayStartColombo(isoDate).getTime() + 24 * 60 * 60 * 1000);
}

/** YYYY-MM-DD for an instant in Asia/Colombo. */
export function isoDateInColombo(value: Date) {
  const shifted = new Date(value.getTime() + COLOMBO_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
