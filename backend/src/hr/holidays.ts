export type StatutoryHolidayEntry = {
  date: string; // YYYY-MM-DD
  name: string;
  kind: 'poya' | 'public';
};

/**
 * Sri Lanka Poya & Public Holidays (2025–2027).
 * 2026: Extraordinary Gazette No. 2438/22.
 * 2027: Extraordinary Gazette No. 2493/05.
 */
export const STATUTORY_HOLIDAYS: StatutoryHolidayEntry[] = [
  // 2025
  { date: '2025-01-13', name: 'Duruthu Full Moon Poya', kind: 'poya' },
  { date: '2025-01-14', name: 'Tamil Thai Pongal Day', kind: 'public' },
  { date: '2025-02-04', name: 'Independence Day', kind: 'public' },
  { date: '2025-02-12', name: 'Navam Full Moon Poya', kind: 'poya' },
  { date: '2025-02-26', name: 'Maha Sivarathri Day', kind: 'public' },
  { date: '2025-03-13', name: 'Medin Full Moon Poya', kind: 'poya' },
  {
    date: '2025-04-13',
    name: 'Day Prior to Sinhala & Tamil New Year',
    kind: 'public',
  },
  { date: '2025-04-14', name: 'Sinhala & Tamil New Year Day', kind: 'public' },
  { date: '2025-04-18', name: 'Good Friday', kind: 'public' },
  { date: '2025-05-01', name: 'May Day', kind: 'public' },
  { date: '2025-05-12', name: 'Vesak Full Moon Poya', kind: 'poya' },
  {
    date: '2025-05-13',
    name: 'Day Following Vesak Full Moon Poya',
    kind: 'public',
  },
  { date: '2025-06-10', name: 'Poson Full Moon Poya', kind: 'poya' },
  { date: '2025-07-10', name: 'Esala Full Moon Poya', kind: 'poya' },
  { date: '2025-08-08', name: 'Nikini Full Moon Poya', kind: 'poya' },
  { date: '2025-09-07', name: 'Binara Full Moon Poya', kind: 'poya' },
  { date: '2025-10-06', name: 'Vap Full Moon Poya', kind: 'poya' },
  { date: '2025-10-20', name: 'Deepavali Festival Day', kind: 'public' },
  { date: '2025-11-05', name: 'Il Full Moon Poya', kind: 'poya' },
  { date: '2025-12-04', name: 'Unduvap Full Moon Poya', kind: 'poya' },
  { date: '2025-12-25', name: 'Christmas Day', kind: 'public' },

  // 2026 (Gazette 2438/22)
  { date: '2026-01-03', name: 'Duruthu Full Moon Poya', kind: 'poya' },
  { date: '2026-01-15', name: 'Tamil Thai Pongal Day', kind: 'public' },
  { date: '2026-02-01', name: 'Navam Full Moon Poya', kind: 'poya' },
  { date: '2026-02-04', name: 'Independence Day', kind: 'public' },
  { date: '2026-02-15', name: 'Maha Sivarathri Day', kind: 'public' },
  { date: '2026-03-02', name: 'Medin Full Moon Poya', kind: 'poya' },
  {
    date: '2026-03-21',
    name: 'Id-Ul-Fitre (Ramazan Festival Day)',
    kind: 'public',
  },
  { date: '2026-04-01', name: 'Bak Full Moon Poya', kind: 'poya' },
  { date: '2026-04-03', name: 'Good Friday', kind: 'public' },
  {
    date: '2026-04-13',
    name: 'Day Prior to Sinhala & Tamil New Year',
    kind: 'public',
  },
  { date: '2026-04-14', name: 'Sinhala & Tamil New Year Day', kind: 'public' },
  { date: '2026-05-01', name: 'Vesak Full Moon Poya / May Day', kind: 'poya' },
  {
    date: '2026-05-02',
    name: 'Day Following Vesak Full Moon Poya',
    kind: 'public',
  },
  {
    date: '2026-05-28',
    name: 'Id-Ul-Allah (Hadji Festival Day)',
    kind: 'public',
  },
  { date: '2026-05-30', name: 'Adhi Poson Full Moon Poya', kind: 'poya' },
  { date: '2026-06-29', name: 'Poson Full Moon Poya', kind: 'poya' },
  { date: '2026-07-29', name: 'Esala Full Moon Poya', kind: 'poya' },
  {
    date: '2026-08-26',
    name: 'Milad-Un-Nabi (Holy Prophet’s Birthday)',
    kind: 'public',
  },
  { date: '2026-08-27', name: 'Nikini Full Moon Poya', kind: 'poya' },
  { date: '2026-09-26', name: 'Binara Full Moon Poya', kind: 'poya' },
  { date: '2026-10-25', name: 'Vap Full Moon Poya', kind: 'poya' },
  { date: '2026-11-08', name: 'Deepavali Festival Day', kind: 'public' },
  { date: '2026-11-24', name: 'Il Full Moon Poya', kind: 'poya' },
  { date: '2026-12-23', name: 'Unduvap Full Moon Poya', kind: 'poya' },
  { date: '2026-12-25', name: 'Christmas Day', kind: 'public' },

  // 2027 (Gazette 2493/05)
  { date: '2027-01-15', name: 'Tamil Thai Pongal Day', kind: 'public' },
  { date: '2027-01-22', name: 'Duruthu Full Moon Poya', kind: 'poya' },
  { date: '2027-02-04', name: 'Independence Day', kind: 'public' },
  { date: '2027-02-20', name: 'Navam Full Moon Poya', kind: 'poya' },
  { date: '2027-03-06', name: 'Maha Sivarathri Day', kind: 'public' },
  {
    date: '2027-03-10',
    name: 'Id-Ul-Fitre (Ramazan Festival Day)',
    kind: 'public',
  },
  { date: '2027-03-22', name: 'Medin Full Moon Poya', kind: 'poya' },
  { date: '2027-03-26', name: 'Good Friday', kind: 'public' },
  {
    date: '2027-04-13',
    name: 'Day Prior to Sinhala & Tamil New Year',
    kind: 'public',
  },
  { date: '2027-04-14', name: 'Sinhala & Tamil New Year Day', kind: 'public' },
  { date: '2027-04-20', name: 'Bak Full Moon Poya', kind: 'poya' },
  {
    date: '2027-05-01',
    name: 'May Day (International Workers’ Day)',
    kind: 'public',
  },
  {
    date: '2027-05-17',
    name: 'Id-Ul-Allah (Hadji Festival Day)',
    kind: 'public',
  },
  { date: '2027-05-19', name: 'Vesak Full Moon Poya', kind: 'poya' },
  {
    date: '2027-05-20',
    name: 'Day Following Vesak Full Moon Poya',
    kind: 'public',
  },
  { date: '2027-06-18', name: 'Poson Full Moon Poya', kind: 'poya' },
  { date: '2027-07-18', name: 'Esala Full Moon Poya', kind: 'poya' },
  {
    date: '2027-08-15',
    name: 'Milad-Un-Nabi (Holy Prophet’s Birthday)',
    kind: 'public',
  },
  { date: '2027-08-16', name: 'Nikini Full Moon Poya', kind: 'poya' },
  { date: '2027-09-15', name: 'Binara Full Moon Poya', kind: 'poya' },
  { date: '2027-10-15', name: 'Vap Full Moon Poya', kind: 'poya' },
  { date: '2027-10-28', name: 'Deepavali Festival Day', kind: 'public' },
  { date: '2027-11-13', name: 'Il Full Moon Poya', kind: 'poya' },
  { date: '2027-12-13', name: 'Unduvap Full Moon Poya', kind: 'poya' },
  { date: '2027-12-25', name: 'Christmas Day', kind: 'public' },
];

const HOLIDAY_BY_DATE = new Map<string, StatutoryHolidayEntry>(
  STATUTORY_HOLIDAYS.map((entry) => [entry.date, entry]),
);

export function toDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isStatutoryHoliday(date: Date): boolean {
  return HOLIDAY_BY_DATE.has(toDateKey(date));
}

export function findStatutoryHoliday(
  date: Date,
): StatutoryHolidayEntry | null {
  return HOLIDAY_BY_DATE.get(toDateKey(date)) ?? null;
}

export function statutoryHolidaysForYear(
  year: number,
): StatutoryHolidayEntry[] {
  const prefix = `${year}-`;
  return STATUTORY_HOLIDAYS.filter((entry) => entry.date.startsWith(prefix));
}

export function utcDateOnly(
  year: number,
  monthIndex: number,
  day: number,
): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}
