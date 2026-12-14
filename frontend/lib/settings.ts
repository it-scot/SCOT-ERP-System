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
  actorRole: Role;
};

export const DEFAULT_SETTINGS: Pick<SystemSettings, "maxPhotoSizeMB" | "maxDocumentSizeMB"> = {
  maxPhotoSizeMB: 2,
  maxDocumentSizeMB: 5,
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
