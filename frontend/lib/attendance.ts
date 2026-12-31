import { apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";
import type { StaffType, WorkSchedule } from "@/lib/users";

export type AttendanceStatus = "PRESENT" | "LATE" | "ABSENT" | "ON_LEAVE" | "HOLIDAY";
export type AttendanceSource = "BIOMETRIC" | "ERP";
export type PunchDirection = "IN" | "OUT";
export type OtConfirmationStatus = "NONE" | "STILL_WORKING" | "TENTATIVE_OUT" | "CONFIRMED_OUT";

export type LeaveAttendanceDiscrepancy =
  | "PRESENT_DURING_APPROVED_LEAVE"
  | "PRESENT_DURING_PENDING_LEAVE"
  | "ON_TIME_ADJUSTED_SCHEDULE"
  | "LATE_AFTER_APPROVED_LEAVE"
  | "LATE_AFTER_PENDING_LEAVE";

export type DailyLeaveInfo = {
  id: string;
  type: string;
  status: string;
  isApproved: boolean;
  isFullDay: boolean;
  isHalfDay: boolean;
  halfDayPeriod: "MORNING" | "AFTERNOON" | null;
  shortLeaveDuration: "MIN_30" | "HOUR_1" | "HOUR_1_5" | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  durationLabel: string;
};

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
  isLeavePunch?: boolean;
  leaveInfo?: DailyLeaveInfo | null;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  adjustedStartTime?: string | null;
  adjustedEndTime?: string | null;
  leaveDiscrepancy?: LeaveAttendanceDiscrepancy | null;
  punches?: AttendancePunch[];
  sessions?: AttendanceSession[];
  intermediateCount?: number;
  workedMinutes?: number;
  breakMinutes?: number;
  intermediateMinutes?: number;
  isCurrentlyIn?: boolean;
  offDayWorkApproved?: boolean;
  otStatus?: OtConfirmationStatus;
  confirmedOutAt?: string | null;
  tentativeOutAt?: string | null;
  otConfirmationMinutes?: number;
  needsOffDayReason?: boolean;
  needsIntermediateReason?: boolean;
  needsLateReason?: boolean;
  needsLeavePunchReason?: boolean;
  needsAbsentReason?: boolean;
  reportingManagerName?: string | null;
  concerns?: AttendanceConcern[];
};

export type AttendanceConcernKind =
  | "OFF_DAY_PUNCH"
  | "INTERMEDIATE_TIME"
  | "LATE_ARRIVAL"
  | "LEAVE_PUNCH"
  | "ABSENT";

export type AttendanceConcern = {
  id: string;
  kind: AttendanceConcernKind;
  hrNote: string | null;
  askedAt: string;
  askedByName?: string | null;
  employeeNote: string | null;
  submittedAt: string | null;
  employeeName?: string | null;
  reportingManagerName?: string | null;
};

export type OffDayWorkStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type OffDayWorkRequest = {
  id: string;
  userId: string;
  date: string;
  reason: string;
  status: OffDayWorkStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    firstName: string | null;
    lastName: string | null;
    employeeId: string | null;
  };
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
  isLeavePunch?: boolean;
  }>;
  yearTrend: AttendanceYearTrend[];
};

export type AttendanceTodayResponse = {
  source: AttendanceSource;
  date: string;
  lastSyncedAt: string;
  employeeId: string | null;
  record: AttendanceRecord | null;
  isOffDay?: boolean;
  offDayWorkApproved?: boolean;
  offDayWork?: {
    id: string;
    status: OffDayWorkStatus;
    reason: string;
  } | null;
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

export type CoworkerAttendanceResponse = AttendanceRegisterResponse & {
  canView: boolean;
};

export function fetchCoworkerAttendance(params: {
  actorUserId: string;
  actorRole: Role;
  year: number;
  month: number;
  userId?: string;
}) {
  return apiGet<CoworkerAttendanceResponse>("/attendance/coworkers", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    year: String(params.year),
    month: String(params.month),
    userId: params.userId,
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

export function fetchOffDayWork(actorUserId: string, actorRole: Role, userId?: string) {
  return apiGet<OffDayWorkRequest[]>("/attendance/off-day-work", {
    actorUserId,
    actorRole,
    userId,
  });
}

export function createOffDayWork(payload: {
  actorUserId: string;
  actorRole: Role;
  date: string;
  reason: string;
}) {
  return apiPost<OffDayWorkRequest>("/attendance/off-day-work", payload);
}

export function decideOffDayWork(
  id: string,
  action: "approve" | "reject",
  payload: { actorUserId: string; actorRole: Role; decisionNote?: string },
) {
  return apiPatch<OffDayWorkRequest>(`/attendance/off-day-work/${id}/${action}`, payload);
}

export function raiseAttendanceConcern(payload: {
  actorUserId: string;
  actorRole: Role;
  userId: string;
  date: string;
  kind: AttendanceConcernKind;
  hrNote?: string;
}) {
  return apiPost<AttendanceConcern>("/attendance/concerns", payload);
}

export function submitAttendanceNote(
  id: string,
  payload: { actorUserId: string; actorRole: Role; employeeNote: string },
) {
  return apiPost<AttendanceConcern>(`/attendance/concerns/${id}/note`, payload);
}

export function attendanceDateKey(value: string) {
  return value.slice(0, 10);
}

const LEAVE_TYPE_DISPLAY: Record<string, string> = {
  ANNUAL: "Annual Leave",
  CASUAL: "Casual Leave",
  MATERNITY: "Maternity Leave",
  PATERNITY: "Paternity Leave",
  BEREAVEMENT: "Bereavement Leave",
  NO_PAY: "No-Pay Leave",
  COMP_OFF: "Comp-Off Leave",
  SHORT_LEAVE: "Short Leave",
  HALF_DAY: "Half-Day Leave",
};

export function formatLeaveTypeLabel(type: string): string {
  return LEAVE_TYPE_DISPLAY[type] ?? type.replace(/_/g, " ");
}

export function formatLeaveApprovalLabel(leave: Pick<DailyLeaveInfo, "status" | "isApproved">): string {
  if (leave.isApproved || leave.status === "APPROVED") return "Manager/HOD Approved";
  if (leave.status === "PENDING_SUPERVISOR") return "Pending Supervisor";
  if (leave.status === "PENDING_HOD") return "Pending HOD";
  if (leave.status === "PENDING_HR") return "Pending HR";
  return "Pending Approval";
}

export function formatLeaveDiscrepancyTag(discrepancy: LeaveAttendanceDiscrepancy): string {
  switch (discrepancy) {
    case "PRESENT_DURING_APPROVED_LEAVE":
      return "Present During Approved Leave";
    case "PRESENT_DURING_PENDING_LEAVE":
      return "Present During Pending Leave";
    case "ON_TIME_ADJUSTED_SCHEDULE":
      return "On Time (Adjusted Schedule)";
    case "LATE_AFTER_APPROVED_LEAVE":
      return "Late Arrival After Approved Leave";
    case "LATE_AFTER_PENDING_LEAVE":
      return "Late Arrival After Pending Leave";
  }
}

export function isActionableLeaveDiscrepancy(
  discrepancy?: LeaveAttendanceDiscrepancy | null,
): boolean {
  return (
    discrepancy === "PRESENT_DURING_APPROVED_LEAVE" ||
    discrepancy === "PRESENT_DURING_PENDING_LEAVE" ||
    discrepancy === "LATE_AFTER_APPROVED_LEAVE" ||
    discrepancy === "LATE_AFTER_PENDING_LEAVE"
  );
}
