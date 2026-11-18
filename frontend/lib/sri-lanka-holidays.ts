/** Static Sri Lanka Poya + public holidays (display only — does not block booking). */

export type SriLankaHoliday = {
  date: string; // YYYY-MM-DD
  name: string;
  type: "poya" | "public";
};

const HOLIDAYS: SriLankaHoliday[] = [
  // 2025
  { date: "2025-01-13", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2025-01-14", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2025-02-04", name: "Independence Day", type: "public" },
  { date: "2025-02-12", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2025-02-26", name: "Mahasivarathri Day", type: "public" },
  { date: "2025-03-13", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2025-04-13", name: "Sinhala & Tamil New Year Eve", type: "public" },
  { date: "2025-04-14", name: "Sinhala & Tamil New Year", type: "public" },
  { date: "2025-04-18", name: "Good Friday", type: "public" },
  { date: "2025-05-01", name: "May Day", type: "public" },
  { date: "2025-05-12", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2025-05-13", name: "Day after Vesak Poya", type: "public" },
  { date: "2025-06-10", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2025-07-10", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2025-08-08", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2025-09-07", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2025-10-06", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2025-10-20", name: "Deepavali", type: "public" },
  { date: "2025-11-05", name: "Il Full Moon Poya", type: "poya" },
  { date: "2025-12-04", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2025-12-25", name: "Christmas Day", type: "public" },
  // 2026
  { date: "2026-01-03", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2026-01-15", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2026-02-04", name: "Independence Day", type: "public" },
  { date: "2026-02-17", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2026-03-15", name: "Mahasivarathri Day", type: "public" },
  { date: "2026-03-18", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2026-04-03", name: "Good Friday", type: "public" },
  { date: "2026-04-13", name: "Sinhala & Tamil New Year Eve", type: "public" },
  { date: "2026-04-14", name: "Sinhala & Tamil New Year", type: "public" },
  { date: "2026-04-16", name: "Bak Full Moon Poya", type: "poya" },
  { date: "2026-05-01", name: "May Day", type: "public" },
  { date: "2026-05-31", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2026-06-01", name: "Day after Vesak Poya", type: "public" },
  { date: "2026-06-29", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2026-07-29", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2026-08-27", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2026-09-26", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2026-10-25", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2026-11-08", name: "Deepavali", type: "public" },
  { date: "2026-11-24", name: "Il Full Moon Poya", type: "poya" },
  { date: "2026-12-23", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2026-12-25", name: "Christmas Day", type: "public" },
  // 2027 (common fixed + approximate Poya placeholders for navigation)
  { date: "2027-01-13", name: "Duruthu Full Moon Poya", type: "poya" },
  { date: "2027-01-15", name: "Tamil Thai Pongal Day", type: "public" },
  { date: "2027-02-04", name: "Independence Day", type: "public" },
  { date: "2027-02-11", name: "Navam Full Moon Poya", type: "poya" },
  { date: "2027-03-06", name: "Mahasivarathri Day", type: "public" },
  { date: "2027-03-13", name: "Medin Full Moon Poya", type: "poya" },
  { date: "2027-03-26", name: "Good Friday", type: "public" },
  { date: "2027-04-13", name: "Sinhala & Tamil New Year Eve", type: "public" },
  { date: "2027-04-14", name: "Sinhala & Tamil New Year", type: "public" },
  { date: "2027-04-26", name: "Bak Full Moon Poya", type: "poya" },
  { date: "2027-05-01", name: "May Day", type: "public" },
  { date: "2027-05-20", name: "Vesak Full Moon Poya", type: "poya" },
  { date: "2027-05-21", name: "Day after Vesak Poya", type: "public" },
  { date: "2027-06-18", name: "Poson Full Moon Poya", type: "poya" },
  { date: "2027-07-18", name: "Esala Full Moon Poya", type: "poya" },
  { date: "2027-08-16", name: "Nikini Full Moon Poya", type: "poya" },
  { date: "2027-09-15", name: "Binara Full Moon Poya", type: "poya" },
  { date: "2027-10-14", name: "Vap Full Moon Poya", type: "poya" },
  { date: "2027-10-29", name: "Deepavali", type: "public" },
  { date: "2027-11-13", name: "Il Full Moon Poya", type: "poya" },
  { date: "2027-12-12", name: "Unduvap Full Moon Poya", type: "poya" },
  { date: "2027-12-25", name: "Christmas Day", type: "public" },
];

const BY_DATE = new Map(HOLIDAYS.map((h) => [h.date, h]));

export function getSriLankaHoliday(isoDate: string): SriLankaHoliday | undefined {
  return BY_DATE.get(isoDate.slice(0, 10));
}

export function isSriLankaHoliday(isoDate: string): boolean {
  return BY_DATE.has(isoDate.slice(0, 10));
}

export function holidaysInMonth(year: number, month: number): SriLankaHoliday[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return HOLIDAYS.filter((h) => h.date.startsWith(prefix));
}
