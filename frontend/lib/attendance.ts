import { apiGet } from "@/lib/api";
import type { StaffType, WorkSchedule } from "@/lib/users";

export type AttendanceStatus = "PRESENT" | "LATE" | "ABSENT" | "ON_LEAVE" | "HOLIDAY";
export type AttendanceSource = "BIOMETRIC" | "ERP";
export type PunchDirection = "IN" | "OUT";

export type AttendancePunch = {
  id: string;
  time: string;
  direction: PunchDirection;
  readerName: string | null;
  deviceName: string | null;
  verifyMode: string | null;
};

export type AttendanceSession = {
  inTime: string;
  outTime: string | null;
  durationMinutes: number;
  isOpen: boolean;
};

export type AttendanceRecord = {
  id: string;
  userId: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  otHours: number;
  otPay: number;
  isDoubleOt: boolean;
  status: AttendanceStatus;
  isOffDayPunch: boolean;
  punches?: AttendancePunch[];
  sessions?: AttendanceSession[];
  intermediateCount?: number;
  workedMinutes?: number;
  breakMinutes?: number;
  isCurrentlyIn?: boolean;
};

export type AttendanceStaff = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
  department: { id: string; name: string } | null;
};

export type AttendanceRegisterRecord = AttendanceRecord & {
  user: AttendanceStaff;
};

export type AttendanceSummary = {
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  holiday: number;
  offDayPunches: number;
  totalOtHours: number;
  totalOtPay: number;
  totalLateMinutes: number;
  totalEarlyLeaveMinutes: number;
  daysRecorded: number;
};

export type AttendanceYearTrend = {
  month: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  holiday: number;
  otHours: number;
  offDayPunches: number;
};

export type AttendanceMonthResponse = {
  source?: AttendanceSource;
  lastSyncedAt?: string;
  user: {
    id: string;
    fullName: string;
    firstName: string;
    lastName: string;
    employeeId: string | null;
    joinedAt: string | null;
    staffType: StaffType;
    role: string;
    department: { id: string; name: string; code: string | null } | null;
    workSchedules: Pick<WorkSchedule, "dayOfWeek" | "startTime" | "endTime" | "isWorking">[];
  };
  year: number;
  month: number;
  records: AttendanceRecord[];
  summary: AttendanceSummary;
  dailyTrend: Array<{
    date: string;
    status: AttendanceStatus;
    late: number;
    present: number;
    otHours: number;
    isOffDayPunch: boolean;
  }>;
  yearTrend: AttendanceYearTrend[];
};

export type AttendanceTodayResponse = {
  source: AttendanceSource;
  date: string;
  lastSyncedAt: string;
  employeeId: string | null;
  record: AttendanceRecord | null;
};

export type CampusTodayAttendanceResponse = {
  source: AttendanceSource;
  date: string;
  lastSyncedAt: string;
  totalActiveStaff: number;
  present: number;
  onTime: number;
  late: number;
  currentlyIn: number;
  onLeave: number;
  notPunchedYet: number;
  totalPunchesToday: number;
  recentPunches: Array<{
    id: string;
    pin: string;
    time: string;
    readerName: string | null;
    deviceName: string | null;
    user: AttendanceStaff | null;
  }>;
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
  ON_LEAVE: "On Leave",
  HOLIDAY: "Holiday",
};

export const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function parseDateOnly(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatAttendanceDate(iso: string) {
  return parseDateOnly(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatClock(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatMinutes(value: number) {
  if (!value) return "—";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours <= 0) return `${minutes} min`;
  return `${hours}h ${minutes}m`;
}

export function formatDurationMinutes(value?: number | null) {
  if (!value || value <= 0) return "—";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatHours(value: number) {
  if (!value) return "—";
  return value.toFixed(2);
}

export function fetchAttendance(userId: string, year: number, month: number) {
  return apiGet<AttendanceMonthResponse>("/attendance", {
    userId,
    year: String(year),
    month: String(month),
  });
}

export type AttendanceRegisterStaff = AttendanceStaff & {
  workSchedules: Pick<WorkSchedule, "dayOfWeek" | "startTime" | "endTime" | "isWorking">[];
};

export type AttendanceRegisterResponse = {
  source?: AttendanceSource;
  lastSyncedAt?: string;
  year: number;
  month: number;
  staff?: AttendanceRegisterStaff[];
  records: AttendanceRegisterRecord[];
  summary: AttendanceSummary;
};

export function fetchAttendanceRegister(params: {
  year: number;
  month: number;
  userId?: string;
  departmentId?: string;
}) {
  return apiGet<AttendanceRegisterResponse>("/attendance/register", {
    year: String(params.year),
    month: String(params.month),
    userId: params.userId,
    departmentId: params.departmentId,
  });
}

export function fetchAttendanceToday(userId: string) {
  return apiGet<AttendanceTodayResponse>("/attendance/today", { userId });
}

export function fetchCampusTodayAttendance() {
  return apiGet<CampusTodayAttendanceResponse>("/attendance/campus-today");
}

export function toAttendanceRegisterRecords(
  data: AttendanceMonthResponse,
): AttendanceRegisterRecord[] {
  const user: AttendanceStaff = {
    id: data.user.id,
    fullName: data.user.fullName,
    firstName: data.user.firstName,
    lastName: data.user.lastName,
    employeeId: data.user.employeeId,
    department: data.user.department
      ? { id: data.user.department.id, name: data.user.department.name }
      : null,
  };
  return data.records.map((row) => ({ ...row, user }));
}
