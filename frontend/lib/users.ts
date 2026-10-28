import { apiGet, apiPatch, apiPost } from "@/lib/api";

export type Role = "EMPLOYEE" | "HOD" | "HR" | "ADMIN_LOGISTICS" | "DI";
export type StaffType = "ACADEMIC" | "NON_ACADEMIC";
export type EmploymentStatus =
  | "PERMANENT"
  | "PROBATION"
  | "CONTRACT"
  | "ACTIVE"
  | "ON_LEAVE"
  | "RESIGNED"
  | "TERMINATED";
export type Title = "MR" | "MRS" | "MS" | "MISS" | "DR" | "PROF";
export type MaritalStatus = "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED" | "OTHER";

export type WorkSchedule = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isWorking: boolean;
};

export type UserDepartment = {
  id: string;
  name: string;
  code: string | null;
};

export type UserListItem = {
  id: string;
  email: string;
  employeeId: string | null;
  title: Title | null;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string | null;
  role: Role;
  staffType: StaffType;
  status: EmploymentStatus;
  departmentId: string | null;
  joinedAt: string | null;
  createdAt: string;
  updatedAt: string;
  department: UserDepartment | null;
};

export type UserDetail = UserListItem & {
  personalEmail: string | null;
  nic: string | null;
  dateOfBirth: string | null;
  maritalStatus: MaritalStatus | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
  emergencyContactAddress: string | null;
  probationEndDate: string | null;
  supervisorId: string | null;
  shiftId: string | null;
  bio: string | null;
  profileImageUrl: string | null;
  bannerImageUrl: string | null;
  cvUrl: string | null;
  cvFileName: string | null;
  supervisor: { id: string; fullName: string; email: string; employeeId: string | null } | null;
  shift: { id: string; name: string; startTime: string; endTime: string } | null;
  workSchedules?: WorkSchedule[];
};

export type UpdateProfilePayload = {
  bio?: string;
  profileImageUrl?: string;
  bannerImageUrl?: string;
  cvUrl?: string;
  cvFileName?: string;
};

export type StaffWritePayload = {
  email?: string;
  personalEmail?: string;
  employeeId?: string;
  title?: Title;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  nic?: string;
  dateOfBirth?: string;
  maritalStatus?: MaritalStatus;
  phone?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  emergencyContactAddress?: string;
  role?: Role;
  staffType?: StaffType;
  status?: EmploymentStatus;
  joinedAt?: string;
  probationEndDate?: string;
  departmentId?: string;
  supervisorId?: string;
  actorRole: Role;
};

export type CreateStaffPayload = StaffWritePayload & {
  email: string;
  firstName: string;
  lastName: string;
};

export type UsersFilters = {
  departmentId?: string;
  role?: Role;
  search?: string;
};

export const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: "Employee",
  HOD: "HOD",
  HR: "HR",
  ADMIN_LOGISTICS: "Admin & Logistics",
  DI: "DI",
};

export const TITLE_LABELS: Record<Title, string> = {
  MR: "Mr",
  MRS: "Mrs",
  MS: "Ms",
  MISS: "Miss",
  DR: "Dr",
  PROF: "Prof",
};

export const MARITAL_LABELS: Record<MaritalStatus, string> = {
  SINGLE: "Single",
  MARRIED: "Married",
  DIVORCED: "Divorced",
  WIDOWED: "Widowed",
  OTHER: "Other",
};

export const STAFF_TYPE_LABELS: Record<StaffType, string> = {
  ACADEMIC: "Academic",
  NON_ACADEMIC: "Non-Academic",
};

export const WEEKDAY_LABELS: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

export function getDesignation(user: Pick<UserListItem, "role" | "staffType" | "department">) {
  if (user.role === "HR") return "Senior HR Executive";
  if (user.role === "DI") return "Head of Digital Infrastructure";
  if (user.role === "ADMIN_LOGISTICS") return "Manager, Admin & Logistics";
  if (user.role === "HOD") return `Head of ${user.department?.name ?? "Department"}`;
  if (user.staffType === "ACADEMIC") {
    return user.department?.name ? `Lecturer, ${user.department.name}` : "Lecturer";
  }
  if (user.department?.name === "Business") return "Programme Coordinator";
  if (user.department?.name === "Finance") return "Junior Accountant";
  return user.department?.name ? `${user.department.name} Officer` : "Staff";
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export const STATUS_LABELS: Record<EmploymentStatus, string> = {
  PERMANENT: "Permanent",
  PROBATION: "Probation",
  CONTRACT: "Contract",
  ACTIVE: "Active",
  ON_LEAVE: "On Leave",
  RESIGNED: "Resigned",
  TERMINATED: "Terminated",
};

export function dummyLeave(id: string) {
  const n = id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return {
    annualUsed: 4 + (n % 8),
    annualTotal: 21,
    casualUsed: 1 + (n % 3),
    casualTotal: 7,
    medicalUsed: n % 4,
    medicalTotal: 14,
  };
}

export function yearsOfService(joinedAt?: string | null) {
  if (!joinedAt) return 0;
  const joined = new Date(joinedAt);
  if (Number.isNaN(joined.getTime())) return 0;
  return Math.max(0, (Date.now() - joined.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

export function formatProfileDate(value?: string | null) {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function fetchUsers(filters?: UsersFilters) {
  return apiGet<UserListItem[]>("/users", {
    departmentId: filters?.departmentId,
    role: filters?.role,
    search: filters?.search,
  });
}

export function fetchUser(id: string) {
  return apiGet<UserDetail>(`/users/${id}`);
}

export function fetchMe(email: string) {
  return apiGet<UserDetail>("/users/me", { email });
}

export function patchUserProfile(id: string, payload: UpdateProfilePayload) {
  return apiPatch<UserDetail>(`/users/${id}/profile`, payload);
}

export function createUser(payload: CreateStaffPayload) {
  return apiPost<UserDetail>("/users", payload);
}

export function updateUser(id: string, payload: StaffWritePayload) {
  return apiPatch<UserDetail>(`/users/${id}`, payload);
}
