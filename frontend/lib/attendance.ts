import { apiGet } from "@/lib/api";
import type { StaffType, WorkSchedule } from "@/lib/users";

export type AttendanceStatus = "PRESENT" | "LATE" | "ABSENT" | "ON_LEAVE" | "HOLIDAY";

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
