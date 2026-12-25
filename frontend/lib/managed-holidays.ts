import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";

export type ManagedHolidayType =
  | "STATUTORY"
  | "PUBLIC_HOLIDAY"
  | "COMPANY_DECLARED"
  | "EVENT";

export type HolidayAudience = "ALL_STAFF" | "ACADEMIC" | "NON_ACADEMIC";

export type ManagedHoliday = {
  id: string;
  date: string;
  name: string;
  type: ManagedHolidayType;
  audience: HolidayAudience;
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
  audience?: HolidayAudience;
  disableBooking: boolean;
  note?: string;
};

export type HolidayManagerRole = "HR" | "DI";

export type ManagedHolidayWritePayload = ManagedHolidayItemInput & {
  actorRole: HolidayManagerRole;
  actorUserId: string;
};

export type ManagedHolidayBulkPayload = {
  actorRole: HolidayManagerRole;
  actorUserId: string;
  holidays: ManagedHolidayItemInput[];
};

export type ManagedHolidayUpdatePayload = {
  actorRole: HolidayManagerRole;
  actorUserId: string;
  date?: string;
  name?: string;
  type?: ManagedHolidayType;
  audience?: HolidayAudience;
  disableBooking?: boolean;
  note?: string | null;
};

export const HOLIDAY_AUDIENCE_LABELS: Record<HolidayAudience, string> = {
  ALL_STAFF: "All Staff",
  ACADEMIC: "Academic",
  NON_ACADEMIC: "Non-Academic",
};

export const HOLIDAY_AUDIENCES: HolidayAudience[] = [
  "ALL_STAFF",
  "ACADEMIC",
  "NON_ACADEMIC",
];

/**
 * Academic staff see Academic + All Staff holidays.
 * Non-Academic staff see Non-Academic + All Staff holidays.
 * System admins (HR / DI / Admin) see all holidays.
 */
export function isHolidayVisibleForStaff(
  holiday: { audience?: HolidayAudience | null },
  user?: {
    staffType?: "ACADEMIC" | "NON_ACADEMIC" | null;
    isSystemAdmin?: boolean | null;
  } | null,
): boolean {
  const audience = holiday.audience ?? "ALL_STAFF";
  if (audience === "ALL_STAFF") return true;
  if (!user || user.isSystemAdmin) return true;
  if (user.staffType === "ACADEMIC") return audience === "ACADEMIC";
  if (user.staffType === "NON_ACADEMIC") return audience === "NON_ACADEMIC";
  return true;
}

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
  params: { actorRole: HolidayManagerRole; actorUserId: string },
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
