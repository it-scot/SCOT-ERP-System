import { apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export const PROJECTOR_FACILITY_NAME = "Projector";
export const DAY_START_MIN = 8 * 60;
export const DAY_END_MIN = 18 * 60;
export const SLOT_MINUTES = 30;
export const SLOT_COUNT = (DAY_END_MIN - DAY_START_MIN) / SLOT_MINUTES;
export const MAX_OCCURRENCES = 52;

const COLOMBO = "Asia/Colombo";

export type BookingType = "CLASSROOM" | "FACILITY";
export type BookingStatus = "CONFIRMED" | "CANCELLED";
export type RecurrenceRule = "WEEKLY" | "BIWEEKLY";

export type FacilitySummary = {
  id: string;
  name: string;
  availableQuantity: number;
  leadTimeHours: number;
  isActive: boolean;
  category: "IT" | "NON_IT";
};

export type ClassroomSummary = {
  id: string;
  name: string;
  seats: number;
  maxSeats: number;
  location: string;
  isActive: boolean;
  builtInFacilities: Array<{
    id: string;
    name: string;
    category: "IT" | "NON_IT";
    leadTimeHours: number;
    isActive: boolean;
  }>;
};

export type BookingRecord = {
  id: string;
  type: BookingType;
  classroomId: string | null;
  facilityTypeId: string | null;
  userId: string;
  startDateTime: string;
  endDateTime: string;
  seatCount: number | null;
  reason: string | null;
  status: BookingStatus;
  cancelledReason: string | null;
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule | null;
  createdAt: string;
  linkedClassroomBookingId: string | null;
  linkedFacilities: Array<{
    id: string;
    status: BookingStatus;
    facilityType: { id: string; name: string } | null;
  }>;
  user: { id: string; fullName: string; employeeId: string | null; role: Role };
  classroom: { id: string; name: string; location: string; seats: number; maxSeats: number } | null;
  facilityType: {
    id: string;
    name: string;
    category: "IT" | "NON_IT";
    availableQuantity: number;
    leadTimeHours: number;
  } | null;
};

export type CreateBookingPayload = {
  userId: string;
  type: BookingType;
  classroomId?: string;
  facilityTypeId?: string;
  startDateTime: string;
  endDateTime: string;
  seatCount?: number;
  facilityTypeIds?: string[];
  reason?: string;
  isRecurring: boolean;
  recurrenceRule?: RecurrenceRule;
  occurrenceCount?: number;
};

export type SaveClassroomPayload = {
  actorRole: Role;
  name: string;
  location: string;
  seats: number;
  maxSeats: number;
  isActive?: boolean;
};

export type CancelBookingPayload = {
  actorUserId: string;
  actorRole: Role;
  cancelledReason: string;
};

export function fetchFacilities() {
  return apiGet<FacilitySummary[]>("/bookings/facilities");
}

export function fetchClassrooms() {
  return apiGet<ClassroomSummary[]>("/bookings/classrooms");
}

export function createClassroom(payload: SaveClassroomPayload) {
  return apiPost<ClassroomSummary>("/bookings/classrooms", payload);
}

export function updateClassroom(id: string, payload: SaveClassroomPayload) {
  return apiPatch<ClassroomSummary>(`/bookings/classrooms/${id}`, payload);
}

export function classroomSeatLabel(seats: number, maxSeats: number) {
  return `${seats} seats · up to ${maxSeats}`;
}

/** Note when a classroom booking asks for more people than the fixed seats. */
export function extraSeatsNote(seatCount: number | null | undefined, seats: number | null | undefined) {
  if (seatCount == null || seats == null || seatCount <= seats) return null;
  return `extra ${seatCount - seats} seats needed`;
}

export function fetchMyBookings(userId: string) {
  return apiGet<BookingRecord[]>("/bookings/my", { userId });
}

export function fetchBookingsOnDate(date: string, type?: BookingType) {
  return apiGet<BookingRecord[]>("/bookings", { date, type });
}

export function createBooking(payload: CreateBookingPayload) {
  return apiPost<{ bookings: BookingRecord[] }>("/bookings", payload);
}

export function cancelBooking(id: string, payload: CancelBookingPayload) {
  return apiPatch<BookingRecord>(`/bookings/${id}/cancel`, payload);
}

export function hasProjector(room: ClassroomSummary) {
  return room.builtInFacilities.some((facility) => facility.name === PROJECTOR_FACILITY_NAME);
}

export function colomboDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: COLOMBO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDateKey(date: string, days: number) {
  const noon = new Date(`${date}T12:00:00+05:30`);
  return colomboDateKey(new Date(noon.getTime() + days * 24 * 60 * 60 * 1000));
}

export function formatDateHeading(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: COLOMBO,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

export function formatWhen(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: COLOMBO,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function leadTimeLabel(hours: number) {
  if (hours <= 0) return "No advance notice";
  if (hours % 24 === 0) {
    const days = hours / 24;
    return `Must book ${days} ${days === 1 ? "day" : "days"} before`;
  }
  return `Must book ${hours} ${hours === 1 ? "hour" : "hours"} before`;
}

export function intervalOnDate(date: string, startMin: number, endMin: number) {
  const dayStart = new Date(`${date}T00:00:00+05:30`).getTime();
  return {
    start: new Date(dayStart + startMin * 60_000),
    end: new Date(dayStart + endMin * 60_000),
  };
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && aEnd > bStart;
}

/** Minutes of a booking that fall on a Colombo calendar day, clamped to that day. */
export function bookingWindowOnDate(booking: Pick<BookingRecord, "startDateTime" | "endDateTime">, date: string) {
  const dayStart = new Date(`${date}T00:00:00+05:30`).getTime();
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  const start = new Date(booking.startDateTime).getTime();
  const end = new Date(booking.endDateTime).getTime();
  if (end <= dayStart || start >= dayEnd) return null;
  return {
    startMin: Math.max(0, Math.round((Math.max(start, dayStart) - dayStart) / 60_000)),
    endMin: Math.min(24 * 60, Math.round((Math.min(end, dayEnd) - dayStart) / 60_000)),
  };
}

export function occurrenceDates(date: string, rule: RecurrenceRule, count: number) {
  const step = rule === "BIWEEKLY" ? 14 : 7;
  return Array.from({ length: count }, (_, index) => addDateKey(date, step * index));
}

export function leadTimeProblem(start: Date, leadHours: number, now = Date.now()) {
  const earliest = now + Math.max(0, leadHours) * 60 * 60 * 1000;
  if (start.getTime() >= earliest) return null;
  if (leadHours <= 0) return "This time has already started.";
  return `${leadTimeLabel(leadHours)}. The earliest start is ${formatWhen(new Date(earliest).toISOString())}.`;
}

/** True when this slot starts before now plus the lead time (Asia/Colombo). A lead of 0 only closes slots that have already started. */
export function slotMissesLeadTime(
  date: string,
  slotStartMin: number,
  leadHours: number,
  now = new Date(),
) {
  const start = intervalOnDate(date, slotStartMin, slotStartMin).start.getTime();
  const earliest = now.getTime() + Math.max(0, leadHours) * 60 * 60 * 1000;
  return start < earliest;
}

export type ScheduleConflict = {
  key: string;
  message: string;
};

export function classroomConflicts(input: {
  rooms: ClassroomSummary[];
  roomIds: string[];
  date: string;
  startMin: number;
  endMin: number;
  occurrences: Array<{ date: string; bookings: BookingRecord[] }>;
}) {
  const conflicts: ScheduleConflict[] = [];
  for (const roomId of input.roomIds) {
    const room = input.rooms.find((item) => item.id === roomId);
    if (!room) continue;
    for (const day of input.occurrences) {
      const taken = day.bookings.some((booking) => {
        if (booking.classroomId !== roomId || booking.status !== "CONFIRMED") return false;
        const window = bookingWindowOnDate(booking, day.date);
        if (!window) return false;
        return rangesOverlap(input.startMin, input.endMin, window.startMin, window.endMin);
      });
      if (taken) {
        conflicts.push({
          key: `${roomId}-${day.date}`,
          message: `${room.name} is already booked ${formatDateHeading(day.date)}, ${formatMinutes(input.startMin)}–${formatMinutes(input.endMin)}.`,
        });
      }
    }
  }
  return conflicts;
}

export function facilityConflict(input: {
  facility: FacilitySummary;
  date: string;
  startMin: number;
  endMin: number;
  occurrences: Array<{ date: string; bookings: BookingRecord[] }>;
  needed?: number;
}) {
  const needed = input.needed ?? 1;
  const conflicts: ScheduleConflict[] = [];
  for (const day of input.occurrences) {
    const taken = day.bookings.filter((booking) => {
      if (booking.facilityTypeId !== input.facility.id || booking.status !== "CONFIRMED") return false;
      const window = bookingWindowOnDate(booking, day.date);
      if (!window) return false;
      return rangesOverlap(input.startMin, input.endMin, window.startMin, window.endMin);
    }).length;
    if (taken + needed > input.facility.availableQuantity) {
      const free = Math.max(0, input.facility.availableQuantity - taken);
      conflicts.push({
        key: `${input.facility.id}-${day.date}`,
        message: `${input.facility.name} has ${free} of ${input.facility.availableQuantity} free on ${formatDateHeading(day.date)} at this time.`,
      });
    }
  }
  return conflicts;
}
