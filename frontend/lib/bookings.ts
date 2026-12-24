import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export const DAY_START_MIN = 8 * 60;
export const DAY_END_MIN = 18 * 60;
export const SLOT_MINUTES = 30;
export const SLOT_COUNT = (DAY_END_MIN - DAY_START_MIN) / SLOT_MINUTES;
export const MAX_OCCURRENCES = 52;

const COLOMBO = "Asia/Colombo";

export type BookingType = "CLASSROOM" | "FACILITY";
export type BookingStatus = "CONFIRMED" | "CANCELLED";
export type RecurrenceRule = "WEEKLY" | "BIWEEKLY";
export type BookingReasonType =
  | "CLASS_CONDUCTION"
  | "LECTURE_CONDUCTION"
  | "EXAM_CONDUCTION"
  | "INTERVIEW_CONDUCTION"
  | "CLEARANCE"
  | "OTHER";

export type ProjectorReasonType = "PRESENTATION" | "LECTURE" | "MEETING" | "OTHER";

export const REASON_OPTIONS: Array<{ value: BookingReasonType; label: string }> = [
  { value: "CLASS_CONDUCTION", label: "Class Conduction" },
  { value: "LECTURE_CONDUCTION", label: "Lecture Conduction" },
  { value: "EXAM_CONDUCTION", label: "Exam Conduction" },
  { value: "INTERVIEW_CONDUCTION", label: "Interview Conduction" },
  { value: "CLEARANCE", label: "Clearance" },
  { value: "OTHER", label: "Other" },
];

export const PROJECTOR_REASON_OPTIONS: Array<{ value: ProjectorReasonType; label: string }> = [
  { value: "PRESENTATION", label: "Presentation" },
  { value: "LECTURE", label: "Lecture" },
  { value: "MEETING", label: "Meeting" },
  { value: "OTHER", label: "Other" },
];

export const PROJECTOR_FACILITY_NAME = "Projector";

export type FacilitySummary = {
  id: string;
  name: string;
  /** Units that can be booked: AVAILABLE assets of the linked Asset type, or a fixed quantity when no type is linked. */
  availableQuantity: number;
  /** Asset type (same category) this facility draws its units from, or null for a fixed quantity. */
  assetType: string | null;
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

export type BuildingSummary = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

/** True when the classroom has an active built-in Projector. */
export function classroomHasProjector(
  room: Pick<ClassroomSummary, "builtInFacilities"> | null | undefined,
) {
  return Boolean(
    room?.builtInFacilities?.some(
      (facility) => facility.name === PROJECTOR_FACILITY_NAME && facility.isActive,
    ),
  );
}

export type BookingRecord = {
  id: string;
  type: BookingType;
  classroomId: string | null;
  facilityTypeId: string | null;
  userId: string;
  startDateTime: string;
  endDateTime: string;
  seatCount: number | null;
  /** Units a facility booking reserves (1 for classrooms). */
  quantity: number;
  reasonType: BookingReasonType | null;
  reason: string | null;
  projectorReasonType: ProjectorReasonType | null;
  projectorReason: string | null;
  specialNote: string | null;
  department: { id: string; name: string } | null;
  bookedFor: Array<{
    user: { id: string; fullName: string; firstName?: string | null; lastName?: string | null };
  }>;
  status: BookingStatus;
  cancelledReason: string | null;
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule | null;
  createdAt: string;
  linkedClassroomBookingId: string | null;
  linkedFacilities: Array<{
    id: string;
    status: BookingStatus;
    quantity: number;
    facilityType: { id: string; name: string } | null;
  }>;
  linkedClassroomBooking?: {
    id: string;
    classroom: { id: string; name: string; location: string } | null;
    department: { id: string; name: string } | null;
    bookedFor?: Array<{
      user: {
        id: string;
        fullName: string;
        firstName?: string | null;
        lastName?: string | null;
      };
    }>;
  } | null;
  user: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    employeeId: string | null;
    role: Role;
  };
  classroom: {
    id: string;
    name: string;
    location: string;
    seats: number;
    maxSeats: number;
    /** Built-in facilities assigned to this room (may be omitted on older cached payloads). */
    builtInFacilities?: Array<{
      id: string;
      name: string;
      category: "IT" | "NON_IT";
      leadTimeHours: number;
      isActive: boolean;
    }>;
  } | null;
  facilityType: {
    id: string;
    name: string;
    category: "IT" | "NON_IT";
    leadTimeHours: number;
  } | null;
};

/** What to show as the reason: the chosen type, or the typed text for Other and for older bookings. */
export function bookingReasonText(booking: Pick<BookingRecord, "reasonType" | "reason">) {
  if (!booking.reasonType) return booking.reason;
  if (booking.reasonType === "OTHER") return booking.reason ? `Other: ${booking.reason}` : "Other";
  return REASON_OPTIONS.find((option) => option.value === booking.reasonType)?.label ?? null;
}

/** Projector need reason for rooms that include a Projector. */
export function projectorReasonText(
  booking: Pick<BookingRecord, "projectorReasonType" | "projectorReason">,
) {
  if (!booking.projectorReasonType) return null;
  if (booking.projectorReasonType === "OTHER") {
    return booking.projectorReason ? `Other: ${booking.projectorReason}` : "Other";
  }
  return (
    PROJECTOR_REASON_OPTIONS.find((option) => option.value === booking.projectorReasonType)?.label ??
    null
  );
}

export type CreateBookingPayload = {
  userId: string;
  /** DI / HR / Admin may Book for staff outside their department. */
  actorRole?: Role;
  type: BookingType;
  classroomId?: string;
  facilityTypeId?: string;
  /** Facility only: book it for that classroom booking's exact time. Start and end are then left out. */
  linkedClassroomBookingId?: string;
  startDateTime?: string;
  endDateTime?: string;
  seatCount?: number;
  reasonType?: BookingReasonType;
  reason?: string;
  projectorReasonType?: ProjectorReasonType;
  projectorReason?: string;
  departmentId?: string;
  bookedForUserIds?: string[];
  specialNote?: string;
  /** Facility only. Units to reserve (default 1). */
  quantity?: number;
  isRecurring: boolean;
  recurrenceRule?: RecurrenceRule;
  occurrenceCount?: number;
  /** Classroom multi-room batch only: IDs already created in the same confirmation pass. */
  siblingBookingIds?: string[];
};

export type SaveClassroomPayload = {
  actorRole: Role;
  name: string;
  location: string;
  seats: number;
  maxSeats: number;
  isActive?: boolean;
  /** Built-in facility type ids (Projector, Monitor, etc.). */
  builtInFacilityIds?: string[];
};

export type AddLinkedFacilitiesPayload = {
  userId: string;
  reason: string;
  facilities: Array<{ facilityTypeId: string; quantity: number }>;
};

export type CancelBookingPayload = {
  actorUserId: string;
  actorRole: Role;
  cancelledReason: string;
};

export function fetchFacilities() {
  return apiGet<FacilitySummary[]>("/bookings/facilities");
}

export function saveFacilityLink(id: string, payload: { actorRole: Role; assetType: string | null }) {
  return apiPatch<FacilitySummary>(`/bookings/facilities/${id}`, payload);
}

export function addLinkedFacilities(classroomBookingId: string, payload: AddLinkedFacilitiesPayload) {
  return apiPost<{ bookings: BookingRecord[] }>(`/bookings/${classroomBookingId}/facilities`, payload);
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

export function deleteClassroom(id: string, actorRole: Role) {
  return apiDelete<{ ok: boolean }>(`/bookings/classrooms/${id}`, { actorRole });
}

export function fetchBuildings() {
  return apiGet<BuildingSummary[]>("/bookings/buildings");
}

export function createBuilding(payload: { actorRole: Role; name: string }) {
  return apiPost<BuildingSummary>("/bookings/buildings", payload);
}

export function updateBuilding(id: string, payload: { actorRole: Role; name: string }) {
  return apiPatch<BuildingSummary>(`/bookings/buildings/${id}`, payload);
}

export function deleteBuilding(id: string, actorRole: Role) {
  return apiDelete<{ ok: boolean }>(`/bookings/buildings/${id}`, { actorRole });
}

export function classroomSeatLabel(seats: number, maxSeats: number) {
  return `${seats} seats · up to ${maxSeats}`;
}

/** Note when a classroom booking asks for more people than the fixed seats. */
export function extraSeatsNote(seatCount: number | null | undefined, seats: number | null | undefined) {
  if (seatCount == null || seats == null || seatCount <= seats) return null;
  return `extra ${seatCount - seats} seats needed`;
}

export type BookingListStatus = "CONFIRMED" | "COMPLETED" | "CANCELLED";

export const BOOKING_LIST_STATUS_OPTIONS: Array<{ value: BookingListStatus; label: string }> = [
  { value: "CONFIRMED", label: "Confirmed (upcoming)" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export type AllBookingsQuery = {
  actorRole: Role;
  from?: string;
  to?: string;
  roomId?: string;
  building?: string;
  departmentId?: string;
  status?: BookingListStatus;
  search?: string;
  sort: "newest" | "oldest";
  page: number;
  limit: number;
};

export type AllBookingsPage = {
  items: BookingRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

/** Admin & Logistics only. Every booking on the campus, one page at a time. */
export function fetchAllBookings(query: AllBookingsQuery) {
  return apiGet<AllBookingsPage>("/bookings", {
    actorRole: query.actorRole,
    from: query.from,
    to: query.to,
    roomId: query.roomId,
    building: query.building,
    departmentId: query.departmentId,
    status: query.status,
    search: query.search?.trim() || undefined,
    sort: query.sort,
    page: String(query.page),
    limit: String(query.limit),
  });
}

export type PublicBookingsFilter = "CONFIRMED" | "COMPLETED" | "CANCELLED" | "ALL";

export const PUBLIC_STATUS_OPTIONS: Array<{ value: PublicBookingsFilter; label: string }> = [
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ALL", label: "All statuses" },
];

/** One row of the public schedule. No booker, email, note, or id. */
export type PublicBooking = {
  startDateTime: string;
  endDateTime: string;
  room: string;
  building: string;
  department: string | null;
  /** Names of the people the booking is for. */
  bookFor: string[];
  reason: string | null;
  seats: number | null;
  facilities: Array<{ name: string; quantity: number }>;
  status: "CONFIRMED" | "COMPLETED" | "CANCELLED";
};

export type PublicHolidayNotice = {
  name: string;
  type: string;
  disableBooking: boolean;
};

export type PublicBookingsResponse = {
  date: string;
  buildings: string[];
  holidays?: PublicHolidayNotice[];
  items: PublicBooking[];
};

export type PublicBookingsQuery = {
  date: string;
  building?: string;
  status: PublicBookingsFilter;
};

/** No authentication. Read-only classroom schedule for one day. */
export function fetchPublicBookings(query: PublicBookingsQuery) {
  return apiGet<PublicBookingsResponse>("/bookings/public", {
    date: query.date,
    building: query.building || undefined,
    status: query.status,
  });
}

export type BookingDisplayStatus = "Confirmed" | "Completed" | "Cancelled";

/** Confirmed bookings that have ended read as Completed. */
export function bookingDisplayStatus(
  booking: Pick<BookingRecord, "status" | "endDateTime">,
  now = Date.now(),
): BookingDisplayStatus {
  if (booking.status === "CANCELLED") return "Cancelled";
  return new Date(booking.endDateTime).getTime() < now ? "Completed" : "Confirmed";
}

export function fetchMyBookings(userId: string) {
  return apiGet<BookingRecord[]>("/bookings/my", { userId });
}

export function fetchBookingsOnDate(date: string, type?: BookingType) {
  return apiGet<BookingRecord[]>("/bookings", { date, type });
}

/** Confirmed bookings overlapping an inclusive Asia/Colombo day range (month calendar). */
export function fetchBookingsInRange(from: string, to: string, type?: BookingType) {
  return apiGet<BookingRecord[]>("/bookings/calendar", { from, to, type });
}

export function createBooking(payload: CreateBookingPayload) {
  return apiPost<{ bookings: BookingRecord[] }>("/bookings", payload);
}

export function cancelBooking(id: string, payload: CancelBookingPayload) {
  return apiPatch<BookingRecord>(`/bookings/${id}/cancel`, payload);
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

export function formatMonthHeading(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: COLOMBO,
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

/** First calendar day of the Asia/Colombo month that contains `date`. */
export function monthStartKey(date: string) {
  return `${date.slice(0, 7)}-01`;
}

/** Last calendar day of the Asia/Colombo month that contains `date`. */
export function monthEndKey(date: string) {
  const start = monthStartKey(date);
  const nextMonth = addMonthsKey(start, 1);
  return addDateKey(nextMonth, -1);
}

export function addMonthsKey(date: string, months: number) {
  const [yearRaw, monthRaw, dayRaw] = date.split("-").map(Number);
  const year = yearRaw + Math.floor((monthRaw - 1 + months) / 12);
  const month = ((((monthRaw - 1 + months) % 12) + 12) % 12) + 1;
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dayRaw, maxDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Monday-first month grid cells for the month containing `date` (Asia/Colombo). */
export function buildMonthGrid(date: string): Array<{ date: string; inMonth: boolean }> {
  const start = monthStartKey(date);
  const end = monthEndKey(date);
  const startWeekday = new Date(`${start}T12:00:00+05:30`).getDay(); // 0=Sun
  const mondayIndex = (startWeekday + 6) % 7; // Mon=0 … Sun=6
  const gridStart = addDateKey(start, -mondayIndex);
  const cells: Array<{ date: string; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const key = addDateKey(gridStart, i);
    cells.push({ date: key, inMonth: key >= start && key <= end });
  }
  // Drop trailing week if it is entirely outside the month
  if (cells.slice(35).every((cell) => !cell.inMonth)) {
    return cells.slice(0, 35);
  }
  return cells;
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

/** True when at least one Day-view slot (08:00–18:00) can still be selected for this lead time. */
export function dayHasOpenBookingSlot(
  date: string,
  leadHours: number,
  now = new Date(),
) {
  for (let start = DAY_START_MIN; start < DAY_END_MIN; start += SLOT_MINUTES) {
    if (!slotMissesLeadTime(date, start, leadHours, now)) return true;
  }
  return false;
}

/**
 * Month-view bookability: a day is open when any provided lead time still has an open slot.
 * `null` entries are ignored (same as Day view locking a row with unknown lead).
 * Empty / all-null lists mean nothing can be booked.
 * `bookingDisabled` covers HR holidays that close the day for new reservations.
 */
export function dayIsBookable(
  date: string,
  leadHoursList: Array<number | null | undefined>,
  now = new Date(),
  options?: { bookingDisabled?: boolean },
) {
  if (options?.bookingDisabled) return false;
  return leadHoursList.some(
    (lead) => lead != null && dayHasOpenBookingSlot(date, lead, now),
  );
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

/** Units of a facility reserved by confirmed bookings that overlap the given minutes on a day. */
export function facilityUnitsTaken(
  bookings: BookingRecord[],
  facilityId: string,
  date: string,
  startMin: number,
  endMin: number,
) {
  return bookings.reduce((sum, booking) => {
    if (booking.facilityTypeId !== facilityId || booking.status !== "CONFIRMED") return sum;
    const window = bookingWindowOnDate(booking, date);
    if (!window) return sum;
    return rangesOverlap(startMin, endMin, window.startMin, window.endMin) ? sum + booking.quantity : sum;
  }, 0);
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
    const taken = facilityUnitsTaken(day.bookings, input.facility.id, day.date, input.startMin, input.endMin);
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
