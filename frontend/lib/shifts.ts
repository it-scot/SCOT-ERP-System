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

/** Asia/Colombo YYYY-MM-DD → schedule day (1=Mon … 7=Sun). */
export function dateKeyToScheduleDay(date: string): number {
  const jsDay = new Date(`${date}T12:00:00+05:30`).getDay(); // 0=Sun
  return jsDay === 0 ? 7 : jsDay;
}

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

/** Parse `HH:mm` (or `H:mm`) to minutes from midnight. */
export function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

/** 12-hour clock label from minutes or `HH:mm`. */
export function formatMinutesAsClock(minsFromMidnight: number) {
  const total =
    ((Math.floor(minsFromMidnight) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour24 = Math.floor(total / 60);
  const minute = Math.floor(total % 60);
  const ampm = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${ampm}`;
}

export function formatTimeAsClock(time: string) {
  const mins = parseTimeToMinutes(time);
  return mins == null ? time : formatMinutesAsClock(mins);
}

/** Compact axis label (`8:00`, `17:30`) from `HH:mm`. */
export function formatTimeShort(time: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return time;
  return `${Number(match[1])}:${match[2]}`;
}

/** Working-day span from offDays (1=Mon…7=Sun). */
export function formatWorkingDays(offDays: number[]) {
  const off = new Set(offDays);
  const days = [1, 2, 3, 4, 5, 6, 7].filter((day) => !off.has(day));
  if (!days.length) return "No working days";
  if (days.length === 7) return "Every day";
  const consecutive = days.every(
    (day, index) => index === 0 || day === days[index - 1]! + 1,
  );
  if (consecutive && days.length > 1) {
    return `${DAY_LABELS[days[0]!]} – ${DAY_LABELS[days[days.length - 1]!]}`;
  }
  return days.map((day) => DAY_LABELS[day] ?? String(day)).join(", ");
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
