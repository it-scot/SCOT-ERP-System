const HOLIDAY_DATES = [
  // 2025 — Poya and statutory (Sri Lanka)
  '2025-01-13',
  '2025-01-14',
  '2025-02-04',
  '2025-02-12',
  '2025-02-26',
  '2025-03-13',
  '2025-04-13',
  '2025-04-14',
  '2025-04-18',
  '2025-05-01',
  '2025-05-12',
  '2025-05-13',
  '2025-06-10',
  '2025-07-10',
  '2025-08-08',
  '2025-09-07',
  '2025-10-06',
  '2025-10-20',
  '2025-11-05',
  '2025-12-04',
  '2025-12-25',
  // 2026
  '2026-01-03',
  '2026-01-15',
  '2026-02-04',
  '2026-02-17',
  '2026-03-15',
  '2026-03-18',
  '2026-04-03',
  '2026-04-13',
  '2026-04-14',
  '2026-04-16',
  '2026-05-01',
  '2026-05-31',
  '2026-06-01',
  '2026-06-29',
  '2026-07-29',
  '2026-08-27',
  '2026-09-26',
  '2026-10-25',
  '2026-11-08',
  '2026-11-24',
  '2026-12-23',
  '2026-12-25',
];

const HOLIDAY_SET = new Set(HOLIDAY_DATES);

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isStatutoryHoliday(date: Date): boolean {
  return HOLIDAY_SET.has(toDateKey(date));
}

export function utcDateOnly(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}
