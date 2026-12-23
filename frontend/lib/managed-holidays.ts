import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";

export type ManagedHolidayType =
  | "STATUTORY"
  | "PUBLIC_HOLIDAY"
  | "COMPANY_DECLARED"
  | "EVENT";

export type ManagedHoliday = {
  id: string;
  date: string;
  name: string;
  type: ManagedHolidayType;
  disableBooking: boolean;
  note: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

export type ManagedHolidayItemInput = {
  date: string;
  name: string;
  type: ManagedHolidayType;
  disableBooking: boolean;
  note?: string;
};

export type ManagedHolidayWritePayload = ManagedHolidayItemInput & {
  actorRole: "HR";
  actorUserId: string;
};

export type ManagedHolidayBulkPayload = {
  actorRole: "HR";
  actorUserId: string;
  holidays: ManagedHolidayItemInput[];
};

export type ManagedHolidayUpdatePayload = {
  actorRole: "HR";
  actorUserId: string;
  date?: string;
  name?: string;
  type?: ManagedHolidayType;
  disableBooking?: boolean;
  note?: string | null;
};

export const MANAGED_HOLIDAY_TYPE_LABELS: Record<ManagedHolidayType, string> = {
  STATUTORY: "Statutory",
  PUBLIC_HOLIDAY: "Public Holiday",
  COMPANY_DECLARED: "Company Declared",
  EVENT: "Event",
};

/** Types offered when adding/editing holidays in HR (Statutory kept for display of legacy rows). */
export const MANAGED_HOLIDAY_FORM_TYPES: ManagedHolidayType[] = [
  "PUBLIC_HOLIDAY",
  "COMPANY_DECLARED",
  "EVENT",
];

export function fetchManagedHolidays(params?: { from?: string; to?: string }) {
  return apiGet<ManagedHoliday[]>("/holidays", {
    from: params?.from,
    to: params?.to,
  });
}

export function createManagedHoliday(payload: ManagedHolidayWritePayload) {
  return apiPost<ManagedHoliday>("/holidays", payload);
}

export function createManagedHolidaysBulk(payload: ManagedHolidayBulkPayload) {
  return apiPost<ManagedHoliday[]>("/holidays/bulk", payload);
}

export function updateManagedHoliday(id: string, payload: ManagedHolidayUpdatePayload) {
  return apiPatch<ManagedHoliday>(`/holidays/${id}`, payload);
}

export type SyncSriLankaHolidaysResult = {
  year: number;
  total: number;
  added: number;
  skipped: number;
};

export function syncSriLankaHolidays(body: {
  actorRole: "HR" | "DI";
  actorUserId: string;
  year: number;
}) {
  return apiPost<SyncSriLankaHolidaysResult>("/holidays/sync-sri-lanka", body);
}

export function deleteManagedHoliday(
  id: string,
  params: { actorRole: "HR"; actorUserId: string },
) {
  return apiDelete<{ ok: boolean }>(`/holidays/${id}`, {
    actorRole: params.actorRole,
    actorUserId: params.actorUserId,
  });
}

/** Dates where at least one HR holiday disables booking. */
export function bookingBlockedDateSet(holidays: ManagedHoliday[]): Set<string> {
  return new Set(
    holidays.filter((holiday) => holiday.disableBooking).map((holiday) => holiday.date),
  );
}

export function managedHolidaysOnDate(holidays: ManagedHoliday[], date: string) {
  return holidays.filter((holiday) => holiday.date === date);
}
