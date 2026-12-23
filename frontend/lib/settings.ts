import { apiGet, apiPatch } from "@/lib/api";
import type { Role } from "@/lib/users";

export type SystemSettings = {
  id: string;
  maxPhotoSizeMB: number;
  maxDocumentSizeMB: number;
  leavePolicyText: string;
  leavePolicyPdfUrl: string | null;
  leavePolicyFileName: string | null;
  campusLogoUrl: string | null;
  generatorLeadTimeHours: number;
  otherFacilityLeadTimeHours: number;
  classroomLeadTimeHours: number;
  otConfirmationMinutes: number;
  updatedAt: string;
};

export type BookingLeadTimes = {
  generatorLeadTimeHours: number;
  otherFacilityLeadTimeHours: number;
  classroomLeadTimeHours: number;
};

export type UpdateSettingsPayload = {
  maxPhotoSizeMB?: number;
  maxDocumentSizeMB?: number;
  leavePolicyPdfUrl?: string | null;
  leavePolicyFileName?: string | null;
  campusLogoUrl?: string | null;
  otConfirmationMinutes?: number;
  actorRole: Role;
};

export const DEFAULT_SETTINGS: Pick<
  SystemSettings,
  "maxPhotoSizeMB" | "maxDocumentSizeMB" | "otConfirmationMinutes"
> = {
  maxPhotoSizeMB: 2,
  maxDocumentSizeMB: 5,
  otConfirmationMinutes: 25,
};

export function fetchSettings() {
  return apiGet<SystemSettings>("/settings");
}

export function patchSettings(payload: UpdateSettingsPayload) {
  return apiPatch<SystemSettings>("/settings", payload);
}

export function patchBookingLeadTimes(payload: BookingLeadTimes & { actorRole: Role }) {
  return apiPatch<BookingLeadTimes>("/settings/booking-lead-times", payload);
}
