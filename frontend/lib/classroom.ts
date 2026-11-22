import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { DashboardView } from "@/lib/dashboard-view";

export type ClassroomFacility =
  | "GENERATOR"
  | "EXTENSION_CORD"
  | "MONITOR"
  | "PROJECTOR"
  | "LAPTOP"
  | "OTHER";

export type ClassroomProgram = "HND" | "DMU" | "C_AND_G" | "OTHER";

export type ClassroomBookingStatus = "CONFIRMED" | "CANCELLED";
export type ClassroomRecurrenceFreq = "NONE" | "DAILY" | "WEEKLY";

export const FACILITY_LABELS: Record<ClassroomFacility, string> = {
  GENERATOR: "Generator",
  EXTENSION_CORD: "Extension Cord",
  MONITOR: "Monitor",
  PROJECTOR: "Projector",
  LAPTOP: "Laptop",
  OTHER: "Other",
};

export const FACILITY_OPTIONS: ClassroomFacility[] = [
  "GENERATOR",
  "EXTENSION_CORD",
  "MONITOR",
  "PROJECTOR",
  "LAPTOP",
  "OTHER",
];

export const PROGRAM_LABELS: Record<ClassroomProgram, string> = {
  HND: "HND",
  DMU: "DMU",
  C_AND_G: "C&G",
  OTHER: "Other",
};

export const PROGRAM_OPTIONS: ClassroomProgram[] = [
  "HND",
  "DMU",
  "C_AND_G",
  "OTHER",
];

export type ClassroomRoom = {
  id: string;
  building: string;
  name: string;
  capacity: number;
  facilities: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ClassroomPerson = {
  id: string;
  fullName: string;
  firstName: string | null;
  lastName?: string | null;
  employeeId: string | null;
  email?: string;
  role: string;
  departmentId?: string | null;
  department?: { id: string; name: string; code: string | null } | null;
};

export type ClassroomBooking = {
  id: string;
  bookerId: string;
  departmentId: string;
  date: string;
  startTime: string;
  endTime: string;
  seats: number;
  reason: string;
  program: ClassroomProgram;
  facilities: string[];
  facilitiesOther: string | null;
  generatorReason: string | null;
  inChargeUserId: string | null;
  inChargeOther: string | null;
  status: ClassroomBookingStatus;
  recurrenceFreq: ClassroomRecurrenceFreq;
  recurrenceGroupId: string | null;
  recurrenceIndex: number;
  cancelledAt: string | null;
  cancelledById: string | null;
  cancelReason: string | null;
  freezeOverrideReason: string | null;
  createdAt: string;
  updatedAt: string;
  rooms: {
    id: string;
    roomId: string;
    room: ClassroomRoom;
  }[];
  booker: ClassroomPerson;
  inChargeUser: ClassroomPerson | null;
  department: { id: string; name: string; code: string | null };
  cancelledBy: {
    id: string;
    fullName: string;
    firstName: string | null;
    role: string;
  } | null;
};

export type CreateRoomPayload = {
  building: string;
  name: string;
  capacity: number;
  facilities?: ClassroomFacility[];
  actorUserId: string;
  actorRole: DashboardView;
};

export type UpdateRoomPayload = {
  building?: string;
  name?: string;
  capacity?: number;
  facilities?: ClassroomFacility[];
  isActive?: boolean;
  actorUserId: string;
  actorRole: DashboardView;
};

export type CreateBookingPayload = {
  bookerId: string;
  date: string;
  startTime: string;
  endTime: string;
  roomIds: string[];
  seats: number;
  reason: string;
  program: ClassroomProgram;
  facilities?: ClassroomFacility[];
  facilitiesOther?: string;
  generatorReason?: string;
  inChargeUserId?: string;
  inChargeOther?: string;
  recurrenceFreq?: ClassroomRecurrenceFreq;
  recurrenceCount?: number;
  freezeOverrideReason?: string;
  actorRole?: DashboardView;
};

/** Display label for who is conducting the session. */
export function formatInCharge(booking: ClassroomBooking) {
  if (booking.inChargeOther?.trim()) return booking.inChargeOther.trim();
  if (booking.inChargeUser?.fullName) return booking.inChargeUser.fullName;
  return booking.booker.fullName;
}

export type CancelBookingPayload = {
  actorUserId: string;
  actorRole: DashboardView;
  /** Required for every cancellation. */
  reason: string;
};

export type BookingFilters = {
  status?: ClassroomBookingStatus;
  from?: string;
  to?: string;
  departmentId?: string;
  roomId?: string;
  bookerId?: string;
};

export function canManageRooms(view: DashboardView) {
  return view === "ADMIN_LOGISTICS" || view === "DI";
}

export function canViewAllBookings(view: DashboardView) {
  return (
    view === "ADMIN_LOGISTICS" ||
    view === "DI" ||
    view === "HR" ||
    view === "COO"
  );
}

export function canOverrideFreeze(view: DashboardView) {
  return view === "ADMIN_LOGISTICS" || view === "DI";
}

export function canCancelAny(view: DashboardView) {
  return view === "DI";
}

export function canBookClassroom(view: DashboardView, hasDepartment: boolean) {
  if (!hasDepartment) return false;
  return (
    view === "EMPLOYEE" ||
    view === "HOD" ||
    view === "COO" ||
    view === "ADMIN_LOGISTICS" ||
    view === "DI" ||
    view === "HR"
  );
}

export function formatRoomLabel(room: Pick<ClassroomRoom, "building" | "name">) {
  return `${room.building} · ${room.name}`;
}

export function formatBookingDate(iso: string) {
  const day = iso.slice(0, 10);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function facilityLabels(
  facilities: string[],
  other?: string | null,
  generatorReason?: string | null,
) {
  return facilities.map((f) => {
    if (f === "GENERATOR" && generatorReason?.trim()) {
      return `Generator (${generatorReason.trim()})`;
    }
    if (f === "OTHER" && other?.trim()) {
      return `Other (${other.trim()})`;
    }
    return FACILITY_LABELS[f as ClassroomFacility] ?? f;
  });
}

/** Comma-separated facilities text for PDF/Excel reports. */
export function formatFacilitiesReport(
  facilities: string[],
  other?: string | null,
  generatorReason?: string | null,
) {
  const labels = facilityLabels(facilities, other, generatorReason);
  return labels.length > 0 ? labels.join(", ") : "—";
}

export type ClassroomCalendarScope = "ALL" | "MINE" | "DEPARTMENT";

export type BookClassroomPrefill = {
  date?: string;
  startTime?: string;
  endTime?: string;
  roomIds?: string[];
};

/** YYYY-MM-DD today in Asia/Colombo. */
export function todayInColomboISO(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Earliest bookable YYYY-MM-DD in Asia/Colombo (+2 days). */
export function earliestBookableDateISO(now = new Date()) {
  const colombo = todayInColomboISO(now);
  const [y, m, d] = colombo.split("-").map(Number);
  const base = Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + 2);
  const date = new Date(base);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function addDaysISO(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + days));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Friday 14:30 Asia/Colombo freeze for that weekend’s Sat/Sun. */
export function frozenWeekendDatesISO(now = new Date()): string[] {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const weekday = get("weekday");
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  const afterFreeze = hour > 14 || (hour === 14 && minute >= 30);
  if (weekday === "Fri" && afterFreeze) {
    const today = todayInColomboISO(now);
    return [addDaysISO(today, 1), addDaysISO(today, 2)];
  }
  return [];
}

export function isDateUnavailableForBooking(isoDate: string, now = new Date()) {
  const day = isoDate.slice(0, 10);
  if (day < earliestBookableDateISO(now)) return true;
  return frozenWeekendDatesISO(now).includes(day);
}

export function timeToMinutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function fetchRooms(includeInactive = false) {
  return apiGet<ClassroomRoom[]>("/classroom/rooms", {
    includeInactive: includeInactive ? "1" : undefined,
  });
}

export function createRoom(payload: CreateRoomPayload) {
  return apiPost<ClassroomRoom>("/classroom/rooms", payload);
}

export function updateRoom(id: string, payload: UpdateRoomPayload) {
  return apiPatch<ClassroomRoom>(`/classroom/rooms/${id}`, payload);
}

export function deleteRoom(
  id: string,
  actorUserId: string,
  actorRole: DashboardView,
) {
  return apiDelete<{ id: string; deleted?: boolean; isActive?: boolean }>(
    `/classroom/rooms/${id}`,
    { actorUserId, actorRole },
  );
}

export function createBooking(payload: CreateBookingPayload) {
  return apiPost<ClassroomBooking | ClassroomBooking[]>(
    "/classroom/bookings",
    payload,
  );
}

export function fetchMyBookings(userId: string, filters?: BookingFilters) {
  return apiGet<ClassroomBooking[]>("/classroom/bookings/my", {
    userId,
    status: filters?.status,
    from: filters?.from,
    to: filters?.to,
    roomId: filters?.roomId,
    bookerId: filters?.bookerId,
  });
}

export function fetchDepartmentBookings(
  hodUserId: string,
  filters?: BookingFilters,
) {
  return apiGet<ClassroomBooking[]>("/classroom/bookings/department", {
    hodUserId,
    status: filters?.status,
    from: filters?.from,
    to: filters?.to,
    roomId: filters?.roomId,
    bookerId: filters?.bookerId,
  });
}

export function fetchAllBookings(
  actorUserId: string,
  actorRole: DashboardView,
  filters?: BookingFilters,
) {
  return apiGet<ClassroomBooking[]>("/classroom/bookings/all", {
    actorUserId,
    actorRole,
    status: filters?.status,
    from: filters?.from,
    to: filters?.to,
    departmentId: filters?.departmentId,
    roomId: filters?.roomId,
    bookerId: filters?.bookerId,
  });
}

export function fetchCalendarBookings(params: {
  actorUserId: string;
  actorRole: DashboardView;
  year: number;
  month: number;
  scope?: ClassroomCalendarScope;
  roomId?: string;
  departmentId?: string;
}) {
  return apiGet<ClassroomBooking[]>("/classroom/bookings/calendar", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    year: String(params.year),
    month: String(params.month),
    scope: params.scope,
    roomId: params.roomId,
    departmentId: params.departmentId,
  });
}

export function fetchBooking(
  id: string,
  actorUserId: string,
  actorRole: DashboardView,
) {
  return apiGet<ClassroomBooking>(`/classroom/bookings/${id}`, {
    actorUserId,
    actorRole,
  });
}

export function cancelBooking(id: string, payload: CancelBookingPayload) {
  return apiPatch<ClassroomBooking>(`/classroom/bookings/${id}/cancel`, payload);
}

export type WeekendBookingsResponse = {
  saturday: string;
  sunday: string;
  bookings: ClassroomBooking[];
  byDate: Record<string, ClassroomBooking[]>;
};

export type TimelineRoomRow = {
  room: ClassroomRoom;
  bookings: ClassroomBooking[];
};

export type TimelineResponse = {
  date: string;
  rooms: TimelineRoomRow[];
  bookings: ClassroomBooking[];
};

export function fetchWeekendBookings(
  actorUserId: string,
  actorRole: DashboardView,
) {
  return apiGet<WeekendBookingsResponse>("/classroom/bookings/weekend", {
    actorUserId,
    actorRole,
  });
}

export function fetchTimelineBookings(params: {
  actorUserId: string;
  actorRole: DashboardView;
  date: string;
  departmentId?: string;
}) {
  return apiGet<TimelineResponse>("/classroom/bookings/timeline", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    date: params.date,
    departmentId: params.departmentId,
  });
}

export type ClassroomBookingLogAction = "CREATED" | "CANCELLED";

export type ClassroomActivityLog = {
  id: string;
  action: ClassroomBookingLogAction;
  performedById: string;
  bookingId: string | null;
  roomId: string | null;
  roomName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  purpose: string | null;
  departmentId: string | null;
  departmentName: string | null;
  createdAt: string;
  performedBy: ClassroomPerson;
  room: Pick<ClassroomRoom, "id" | "building" | "name"> | null;
  department: { id: string; name: string; code: string | null } | null;
};

export type ClassroomActivityLogsResponse = {
  items: ClassroomActivityLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ClassroomActivityLogFilters = {
  from?: string;
  to?: string;
  action?: ClassroomBookingLogAction | "";
  roomId?: string;
  departmentId?: string;
  userId?: string;
  page?: number;
  pageSize?: number;
};

export function canViewClassroomActivityLog(view: DashboardView) {
  return view === "DI";
}

export function canViewClassroomUtilization(view: DashboardView) {
  return (
    view === "ADMIN_LOGISTICS" ||
    view === "DI" ||
    view === "HR" ||
    view === "COO"
  );
}

export type ClassroomUtilizationRoomRow = {
  roomId: string;
  building: string;
  name: string;
  capacity: number;
  bookedHours: number;
  availableHours: number;
  utilizationPct: number;
  bookingCount: number;
};

export type ClassroomUtilizationDepartmentRow = {
  departmentId: string;
  name: string;
  code: string | null;
  bookedHours: number;
  bookingCount: number;
  sharePct: number;
};

export type ClassroomUtilizationPeakHour = {
  hour: number;
  label: string;
  bookedHours: number;
};

export type ClassroomUtilizationReport = {
  from: string;
  to: string;
  dayCount: number;
  hoursPerDay: number;
  summary: {
    roomCount: number;
    bookingCount: number;
    bookedHours: number;
    availableHours: number;
    utilizationPct: number;
    peakHourLabel: string | null;
  };
  rooms: ClassroomUtilizationRoomRow[];
  mostUsed: ClassroomUtilizationRoomRow[];
  leastUsed: ClassroomUtilizationRoomRow[];
  underUtilized: ClassroomUtilizationRoomRow[];
  departments: ClassroomUtilizationDepartmentRow[];
  peakHours: ClassroomUtilizationPeakHour[];
};

export function fetchClassroomUtilization(params: {
  actorUserId: string;
  actorRole: DashboardView;
  from: string;
  to: string;
}) {
  return apiGet<ClassroomUtilizationReport>("/classroom/bookings/utilization", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    from: params.from,
    to: params.to,
  });
}

export function fetchClassroomActivityLogs(params: {
  actorUserId: string;
  actorRole: DashboardView;
  filters?: ClassroomActivityLogFilters;
}) {
  const f = params.filters ?? {};
  return apiGet<ClassroomActivityLogsResponse>(
    "/classroom/bookings/activity-logs",
    {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      from: f.from,
      to: f.to,
      action: f.action || undefined,
      roomId: f.roomId || undefined,
      departmentId: f.departmentId || undefined,
      userId: f.userId || undefined,
      page: f.page ? String(f.page) : undefined,
      pageSize: f.pageSize ? String(f.pageSize) : undefined,
    },
  );
}
