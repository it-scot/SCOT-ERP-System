import { apiGet } from "@/lib/api";
import type { StaffType, UserDepartment } from "@/lib/users";

export type LeaveType =
  | "ANNUAL"
  | "CASUAL"
  | "MATERNITY"
  | "PATERNITY"
  | "BEREAVEMENT"
  | "NO_PAY"
  | "COMP_OFF";

export type LeaveBalance = {
  id: string;
  userId: string;
  year: number;
  leaveType: LeaveType;
  entitled: number;
  used: number;
  remaining: number;
};

export type LeaveUser = {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  employeeId: string | null;
  joinedAt: string | null;
  staffType: StaffType;
  role: string;
  department: UserDepartment | null;
};

export type LeaveBalancesResponse = {
  user: LeaveUser;
  year: number;
  balances: LeaveBalance[];
};

export type LeaveOverviewRow = LeaveBalancesResponse;

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  ANNUAL: "Annual leave",
  CASUAL: "Casual leave",
  MATERNITY: "Maternity",
  PATERNITY: "Paternity",
  BEREAVEMENT: "Bereavement",
  NO_PAY: "No-pay",
  COMP_OFF: "Comp-off / Lieu",
};

export const PRIMARY_LEAVE_TYPES: LeaveType[] = ["ANNUAL", "CASUAL"];

export function pickBalance(balances: LeaveBalance[] | undefined, type: LeaveType) {
  return balances?.find((row) => row.leaveType === type);
}

export function fetchLeaveBalances(userId: string, year?: number) {
  return apiGet<LeaveBalancesResponse>("/leave/balances", {
    userId,
    year: year ? String(year) : undefined,
  });
}

export function fetchLeaveOverview(year?: number) {
  return apiGet<LeaveOverviewRow[]>("/leave/overview", {
    year: year ? String(year) : undefined,
  });
}
