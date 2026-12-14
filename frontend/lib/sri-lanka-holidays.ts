/** Static Sri Lanka public holidays (display only — does not block booking). */

export type SriLankaHoliday = {
  date: string; // YYYY-MM-DD
  name: string;
  type: "poya" | "public";
};

/**
 * Official Gazette public/bank holidays where available.
 * 2026: Extraordinary Gazette No. 2438/22 (27 May 2025).
 * 2027: Extraordinary Gazette No. 2493/05 (16 June 2026).
 * 2025 kept for navigation through past months.
 */
const HOLIDAYS: SriLankaHoliday[] = [
  // 2025
  { date: "2025-01-13", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2025-01-14", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2025-02-04", name: "Independence Day", type: "public" },
  { date: "2025-02-12", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2025-02-26", name: "Maha Sivarathri Day", type: "public" },
  { date: "2025-03-13", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2025-04-13", name: "Day Prior to Sinhala & Tamil New Year", type: "public" },
  { date: "2025-04-14", name: "Sinhala & Tamil New Year Day", type: "public" },
  { date: "2025-04-18", name: "Good Friday", type: "public" },
  { date: "2025-05-01", name: "May Day", type: "public" },
  { date: "2025-05-12", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2025-05-13", name: "Day Following Vesak Full Moon Poya", type: "public" },
  { date: "2025-06-10", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2025-07-10", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2025-08-08", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2025-09-07", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2025-10-06", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2025-10-20", name: "Deepavali Festival Day", type: "public" },
  { date: "2025-11-05", name: "Il Full Moon Poya", type: "poya" },
  { date: "2025-12-04", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2025-12-25", name: "Christmas Day", type: "public" },

  // 2026 (Gazette 2438/22)
  { date: "2026-01-03", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2026-01-15", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2026-02-01", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2026-02-04", name: "Independence Day", type: "public" },
  { date: "2026-02-15", name: "Maha Sivarathri Day", type: "public" },
  { date: "2026-03-02", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2026-03-21", name: "Id-Ul-Fitre (Ramazan Festival Day)", type: "public" },
  { date: "2026-04-01", name: "Bak Full Moon Poya", type: "poya" },
  { date: "2026-04-03", name: "Good Friday", type: "public" },
  { date: "2026-04-13", name: "Day Prior to Sinhala & Tamil New Year", type: "public" },
  { date: "2026-04-14", name: "Sinhala & Tamil New Year Day", type: "public" },
  { date: "2026-05-01", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2026-05-01", name: "May Day (International Workers’ Day)", type: "public" },
  { date: "2026-05-02", name: "Day Following Vesak Full Moon Poya", type: "public" },
  { date: "2026-05-28", name: "Id-Ul-Allah (Hadji Festival Day)", type: "public" },
  { date: "2026-05-30", name: "Adhi Poson Full Moon Poya", type: "poya" },
  { date: "2026-06-29", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2026-07-29", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2026-08-26", name: "Milad-Un-Nabi (Holy Prophet’s Birthday)", type: "public" },
  { date: "2026-08-27", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2026-09-26", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2026-10-25", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2026-11-08", name: "Deepavali Festival Day", type: "public" },
  { date: "2026-11-24", name: "Il Full Moon Poya", type: "poya" },
  { date: "2026-12-23", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2026-12-25", name: "Christmas Day", type: "public" },

  // 2027 (Gazette 2493/05)
  { date: "2027-01-15", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2027-01-22", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2027-02-04", name: "Independence Day", type: "public" },
  { date: "2027-02-20", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2027-03-06", name: "Maha Sivarathri Day", type: "public" },
  { date: "2027-03-10", name: "Id-Ul-Fitre (Ramazan Festival Day)", type: "public" },
  { date: "2027-03-22", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2027-03-26", name: "Good Friday", type: "public" },
  { date: "2027-04-13", name: "Day Prior to Sinhala & Tamil New Year", type: "public" },
  { date: "2027-04-14", name: "Sinhala & Tamil New Year Day", type: "public" },
  { date: "2027-04-20", name: "Bak Full Moon Poya", type: "poya" },
  { date: "2027-05-01", name: "May Day (International Workers’ Day)", type: "public" },
  { date: "2027-05-17", name: "Id-Ul-Allah (Hadji Festival Day)", type: "public" },
  { date: "2027-05-19", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2027-05-20", name: "Day Following Vesak Full Moon Poya", type: "public" },
  { date: "2027-06-18", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2027-07-18", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2027-08-15", name: "Milad-Un-Nabi (Holy Prophet’s Birthday)", type: "public" },
  { date: "2027-08-16", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2027-09-15", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2027-10-15", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2027-10-28", name: "Deepavali Festival Day", type: "public" },
  { date: "2027-11-13", name: "Il Full Moon Poya", type: "poya" },
  { date: "2027-12-13", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2027-12-25", name: "Christmas Day", type: "public" },
];

const BY_DATE = new Map<string, SriLankaHoliday[]>();
for (const holiday of HOLIDAYS) {
  const list = BY_DATE.get(holiday.date) ?? [];
  list.push(holiday);
  BY_DATE.set(holiday.date, list);
}

export function getSriLankaHolidays(isoDate: string): SriLankaHoliday[] {
  return BY_DATE.get(isoDate.slice(0, 10)) ?? [];
}

/** First holiday for the date, if any (compat helper). */
export function getSriLankaHoliday(isoDate: string): SriLankaHoliday | undefined {
  return getSriLankaHolidays(isoDate)[0];
}

export function isSriLankaHoliday(isoDate: string): boolean {
  return BY_DATE.has(isoDate.slice(0, 10));
}

export function holidaysInMonth(year: number, month: number): SriLankaHoliday[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return HOLIDAYS.filter((h) => h.date.startsWith(prefix));
}

/** Short label for calendar cells (joined when multiple fall on one day). */
export function holidayLabelForDate(isoDate: string): string | null {
  const list = getSriLankaHolidays(isoDate);
  if (list.length === 0) return null;
  return list.map((h) => h.name).join(" · ");
}
