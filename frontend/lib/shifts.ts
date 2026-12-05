import { apiGet, apiPatch, apiPost } from "@/lib/api";
import type { StaffType } from "@/lib/users";

export type ShiftStaffType = "ACADEMIC" | "NON_ACADEMIC" | "BOTH";

export type WorkingShift = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  offDays: number[];
  staffType: ShiftStaffType;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { users: number };
};

export type ShiftWritePayload = {
  actorRole: "HR";
  name: string;
  startTime: string;
  endTime: string;
  offDays: number[];
  staffType: ShiftStaffType;
  isActive?: boolean;
};

export type ShiftUpdatePayload = {
  actorRole: "HR";
  name?: string;
  startTime?: string;
  endTime?: string;
  offDays?: number[];
  staffType?: ShiftStaffType;
  isActive?: boolean;
};

/** 1=Mon … 7=Sun (matches backend work schedules). */
export const DAY_LABELS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

export const SHIFT_STAFF_TYPE_LABELS: Record<ShiftStaffType, string> = {
  ACADEMIC: "Academic",
  NON_ACADEMIC: "Non-Academic",
  BOTH: "Both",
};

export function formatOffDays(offDays: number[]) {
  if (!offDays.length) return "None";
  return [...offDays]
    .sort((a, b) => a - b)
    .map((day) => DAY_LABELS[day] ?? String(day))
    .join(", ");
}

export function formatShiftHours(startTime: string, endTime: string) {
  return `${startTime} – ${endTime}`;
}

export function shiftLabel(shift: Pick<WorkingShift, "name" | "startTime" | "endTime">) {
  return `${shift.name} (${formatShiftHours(shift.startTime, shift.endTime)})`;
}

export function fetchShifts(params?: {
  forStaffType?: StaffType;
  activeOnly?: boolean;
  staffType?: ShiftStaffType;
}) {
  return apiGet<WorkingShift[]>("/shifts", {
    forStaffType: params?.forStaffType,
    activeOnly: params?.activeOnly ? "true" : undefined,
    staffType: params?.staffType,
  });
}

export function createShift(payload: ShiftWritePayload) {
  return apiPost<WorkingShift>("/shifts", payload);
}

export function updateShift(id: string, payload: ShiftUpdatePayload) {
  return apiPatch<WorkingShift>(`/shifts/${id}`, payload);
}
