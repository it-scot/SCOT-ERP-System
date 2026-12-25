import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPostFormData,
  type PaginatedResponse,
} from "@/lib/api";

export type Role =
  | "EMPLOYEE"
  | "HOD"
  | "DEPUTY_HOD"
  | "HR"
  | "ADMIN_LOGISTICS"
  | "DI"
  | "COO"
  | "CEO"
  | "CFO"
  | "CAO";
export type StaffType = "ACADEMIC" | "NON_ACADEMIC";
export type EmploymentStatus =
  | "PERMANENT"
  | "PROBATION"
  | "CONTRACT"
  | "INTERN"
  | "TRAINEE"
  | "ACTIVE"
  | "ON_LEAVE"
  | "RESIGNED"
  | "TERMINATED"
  | "DISMISSED";
export type Title = "MR" | "MRS" | "MS" | "MISS" | "DR" | "PROF" | "REV";
export type MaritalStatus = "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED" | "OTHER";
export type Gender = "MALE" | "FEMALE" | "OTHER";

/** Active statuses selectable when reactivating a soft-deleted staff member. */
export type ReactivateEmploymentStatus =
  | "PERMANENT"
  | "PROBATION"
  | "CONTRACT"
  | "INTERN"
  | "TRAINEE";

export const REACTIVATE_EMPLOYMENT_STATUSES: readonly ReactivateEmploymentStatus[] = [
  "PERMANENT",
  "PROBATION",
  "CONTRACT",
  "INTERN",
  "TRAINEE",
];

/** Soft-deleted / exited statuses (hidden from default directory and pickers). */
export type InactiveEmploymentStatus = "RESIGNED" | "TERMINATED" | "DISMISSED";

export const EXIT_EMPLOYMENT_STATUSES: readonly InactiveEmploymentStatus[] = [
  "RESIGNED",
  "TERMINATED",
  "DISMISSED",
];

export const INACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  ...EXIT_EMPLOYMENT_STATUSES,
];

/** Statuses that use temporary Staff IDs (T1, T2, …). */
export const TEMPORARY_STAFF_ID_STATUSES: EmploymentStatus[] = [
  "CONTRACT",
  "INTERN",
  "TRAINEE",
];

export function usesTemporaryStaffId(status: EmploymentStatus) {
  return TEMPORARY_STAFF_ID_STATUSES.includes(status);
}

/** Resigned / Terminated / Dismissed may keep either numeric or T# Staff IDs. */
export function allowsEitherStaffIdFormat(status: EmploymentStatus) {
  return INACTIVE_EMPLOYMENT_STATUSES.includes(status);
}

/** Statuses offered on the staff Add/Edit form (ACTIVE / ON_LEAVE remain in DB for legacy rows). */
export const STAFF_FORM_STATUS_OPTIONS: EmploymentStatus[] = [
  "PERMANENT",
  "PROBATION",
  "CONTRACT",
  "INTERN",
  "TRAINEE",
  "RESIGNED",
  "TERMINATED",
  "DISMISSED",
];

/** Marital options on the staff form (OTHER remains in DB for legacy rows). */
export const STAFF_FORM_MARITAL_OPTIONS: MaritalStatus[] = [
  "SINGLE",
  "MARRIED",
  "DIVORCED",
  "WIDOWED",
];

export const PHONE_PLACEHOLDER = "+94701234567";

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

export type EmployeePersonalInfo = {
  id: string;
  userId: string;
  passportNumber: string | null;
  permanentAddress: string | null;
  temporaryAddress: string | null;
  landline: string | null;
  personalMobile1: string | null;
  personalMobile2: string | null;
  personalEmail: string | null;
  medicalConditions: string | null;
  allergies: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankBranch: string | null;
};

export type SpouseInfo = {
  id: string;
  userId: string;
  title: Title | null;
  name: string | null;
  nic: string | null;
  dateOfBirth: string | null;
  workplace: string | null;
  designation: string | null;
  address: string | null;
  workplaceAddress: string | null;
  mobile: string | null;
  mobile2: string | null;
  landline: string | null;
  relationship: string | null;
};

export type ChildInfo = {
  id: string;
  userId: string;
  name: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  order: number;
};

export type SecondaryRoleInfo = {
  id: string;
  userId: string;
  role: string;
  effectiveDate: string | null;
  endDate: string | null;
};

export type UserListItem = {
  id: string;
  email: string;
  employeeId: string | null;
  title: Title | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string;
  phone: string | null;
  role: Role;
  staffType: StaffType;
  status: EmploymentStatus;
  isSystemAdmin?: boolean;
  departmentId: string | null;
  joinedAt: string | null;
  resignedAt?: string | null;
  designation?: string | null;
  createdAt: string;
  updatedAt: string;
  profileImageUrl?: string | null;
  department: UserDepartment | null;
};

export type UserDetail = UserListItem & {
  personalEmail: string | null;
  nic: string | null;
  dateOfBirth: string | null;
  maritalStatus: MaritalStatus | null;
  gender: Gender | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
  emergencyContactAddress: string | null;
  probationEndDate: string | null;
  epfName: string | null;
  resignedAt: string | null;
  designation: string | null;
  supervisorId: string | null;
  shiftId: string | null;
  bio: string | null;
  profileImageUrl: string | null;
  bannerImageUrl: string | null;
  cvUrl: string | null;
  cvFileName: string | null;
  personalInfo: EmployeePersonalInfo | null;
  spouse: SpouseInfo | null;
  children: ChildInfo[];
  secondaryRoles: SecondaryRoleInfo[];
  supervisor: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    email: string;
    employeeId: string | null;
  } | null;
  shift: {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
    offDays?: number[];
    staffType?: "ACADEMIC" | "NON_ACADEMIC" | "BOTH";
    isActive?: boolean;
  } | null;
  workSchedules?: WorkSchedule[];
  employeeDocuments?: EmployeeDocument[];
  onboardingEnrolled?: {
    id: string;
    joiningDate: string;
    enrolledAt: string | null;
    scotEmail: string | null;
    itPreparationItems?: Array<{
      assetId?: string;
      assetCode?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }> | null;
    adminPreparationItems?: Array<{
      assetId?: string;
      assetCode?: string;
      name: string;
      serialNumber?: string;
      quantity: number;
    }> | null;
  } | null;
};

export type EmployeeDocumentKind =
  | "NIC"
  | "BIRTH_CERTIFICATE"
  | "POLICE_REPORT"
  | "MEDICAL_REPORT"
  | "EDUCATION_CERTIFICATE"
  | "BANK_PASSBOOK"
  | "CV"
  | "SERVICE_LETTER";

export type EmployeeDocument = {
  id: string;
  kind: EmployeeDocumentKind;
  fileName: string;
  fileUrl: string;
  createdAt: string;
};

export type UpdateProfilePayload = {
  bio?: string;
  profileImageUrl?: string;
  bannerImageUrl?: string;
  cvUrl?: string;
  cvFileName?: string;
};

export type PersonalInfoPayload = {
  passportNumber?: string;
  permanentAddress?: string;
  temporaryAddress?: string;
  landline?: string;
  personalMobile1?: string;
  personalMobile2?: string;
  personalEmail?: string;
  medicalConditions?: string;
  allergies?: string;
  doctorName?: string;
  doctorPhone?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankBranch?: string;
};

export type SpousePayload = {
  title?: Title;
  name?: string;
  nic?: string;
  dateOfBirth?: string;
  workplace?: string;
  designation?: string;
  address?: string;
  workplaceAddress?: string;
  mobile?: string;
  mobile2?: string;
  landline?: string;
  relationship?: string;
};

export type ChildPayload = {
  name: string;
  dateOfBirth?: string;
  gender?: Gender;
  order: number;
};

export type SecondaryRolePayload = {
  role: string;
  effectiveDate?: string;
  endDate?: string;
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
  gender?: Gender;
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
  epfName?: string;
  resignedAt?: string;
  designation?: string;
  departmentId?: string;
  /** CUID of supervisor; `null` clears and triggers department-HOD auto-link. */
  supervisorId?: string | null;
  shiftId?: string;
  personalInfo?: PersonalInfoPayload;
  spouse?: SpousePayload;
  children?: ChildPayload[];
  secondaryRoles?: SecondaryRolePayload[];
  actorRole: Role;
};

export type CreateStaffPayload = StaffWritePayload & {
  email: string;
  fullName: string;
  gender: Gender;
  title: Title;
  designation: string;
  shiftId: string;
};

/** Soft-deleted / inactive staff (hidden from default directory). */
export function isInactiveStaff(user: { status: EmploymentStatus }) {
  return INACTIVE_EMPLOYMENT_STATUSES.includes(user.status);
}

/** Card / table list: firstName + lastName (falls back to fullName, then "Staff"). */
export function formatStaffCardName(user: {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
}) {
  const short = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return short || user.fullName?.trim() || "Staff";
}

/** Header / short display: Title + firstName + lastName (falls back to fullName). */
export function formatStaffHeaderName(user: {
  title?: Title | null;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
}) {
  const title = user.title ? `${TITLE_LABELS[user.title]}. ` : "";
  return `${title}${formatStaffCardName(user)}`;
}

export type UsersFilters = {
  departmentId?: string;
  role?: Role;
  status?: EmploymentStatus;
  includeInactive?: boolean;
  search?: string;
};

export type UsersPageFilters = UsersFilters & {
  page: number;
  limit: number;
};

export const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: "Employee",
  HOD: "HOD",
  DEPUTY_HOD: "Deputy HOD",
  HR: "HR",
  ADMIN_LOGISTICS: "Admin & Logistics",
  DI: "DI",
  COO: "COO",
  CEO: "CEO",
  CFO: "CFO",
  CAO: "CAO",
};

export const TITLE_LABELS: Record<Title, string> = {
  MR: "Mr",
  MRS: "Mrs",
  MS: "Ms",
  MISS: "Miss",
  DR: "Dr",
  PROF: "Prof",
  REV: "Rev",
};

export const MARITAL_LABELS: Record<MaritalStatus, string> = {
  SINGLE: "Single",
  MARRIED: "Married",
  DIVORCED: "Divorced",
  WIDOWED: "Widowed",
  OTHER: "Other",
};

export const GENDER_LABELS: Record<Gender, string> = {
  MALE: "Male",
  FEMALE: "Female",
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

export function getDesignation(
  user: Pick<UserListItem, "role" | "staffType" | "department"> & {
    designation?: string | null;
  },
) {
  if (user.designation?.trim()) return user.designation.trim();
  if (user.role === "HR") return "Senior HR Executive";
  if (user.role === "DI") return "Head of Digital Infrastructure";
  if (user.role === "ADMIN_LOGISTICS") return "Manager, Admin & Logistics";
  if (user.role === "HOD") return `Head of ${user.department?.name ?? "Department"}`;
  if (user.staffType === "ACADEMIC") {
    return user.department?.name ? `Lecturer, ${user.department.name}` : "Lecturer";
  }
  if (
    user.department?.name === "Business" ||
    user.department?.name === "Business Management" ||
    user.department?.name === "School of Business Management"
  ) {
    return "Programme Coordinator";
  }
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
  PROBATION: "Probationary",
  CONTRACT: "Contract",
  INTERN: "Intern",
  TRAINEE: "Trainee",
  ACTIVE: "Active",
  ON_LEAVE: "On Leave",
  RESIGNED: "Resigned",
  TERMINATED: "Terminated",
  DISMISSED: "Dismissed",
};

/**
 * Map import/form text to EmploymentStatus.
 * Accepts enum codes and display labels (e.g. Probation / Probationary → PROBATION).
 */
export function parseEmploymentStatus(raw: string): EmploymentStatus | null {
  const key = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  const aliases: Record<string, EmploymentStatus> = {
    PERMANENT: "PERMANENT",
    PROBATION: "PROBATION",
    PROBATIONARY: "PROBATION",
    CONTRACT: "CONTRACT",
    INTERN: "INTERN",
    TRAINEE: "TRAINEE",
    ACTIVE: "ACTIVE",
    ON_LEAVE: "ON_LEAVE",
    ONLEAVE: "ON_LEAVE",
    RESIGNED: "RESIGNED",
    TERMINATED: "TERMINATED",
    DISMISSED: "DISMISSED",
  };
  return aliases[key] ?? null;
}

export function staffIdMatchesStatus(
  employeeId: string,
  status: EmploymentStatus,
): boolean {
  const id = employeeId.trim().toUpperCase();
  if (allowsEitherStaffIdFormat(status)) return /^(\d+|T\d+)$/.test(id);
  if (usesTemporaryStaffId(status)) return /^T\d+$/.test(id);
  return /^\d+$/.test(id);
}

export function staffIdStatusMismatchMessage(status: EmploymentStatus): string {
  if (usesTemporaryStaffId(status)) {
    return "Temporary Staff ID must look like T1, T2, T11 for Intern / Trainee / Contract";
  }
  if (allowsEitherStaffIdFormat(status)) {
    return "Staff ID must be digits (56) or temporary T# (T1) for Resigned / Terminated / Dismissed";
  }
  return "Staff ID must be numbers only for this employment status";
}

export function yearsOfService(joinedAt?: string | null) {
  if (!joinedAt) return 0;
  const joined = new Date(joinedAt);
  if (Number.isNaN(joined.getTime())) return 0;
  return Math.max(0, (Date.now() - joined.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

/** Calendar years / months / days since date joined (display only; not stored). */
export function yearsOfServiceParts(
  joinedAt?: string | null,
  asOf: Date = new Date(),
): { years: number; months: number; days: number } | null {
  if (!joinedAt) return null;
  const start = new Date(joinedAt);
  if (Number.isNaN(start.getTime())) return null;
  if (start > asOf) return { years: 0, months: 0, days: 0 };

  let years = asOf.getFullYear() - start.getFullYear();
  let months = asOf.getMonth() - start.getMonth();
  let days = asOf.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(asOf.getFullYear(), asOf.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { years, months, days };
}

export function formatYearsOfService(joinedAt?: string | null) {
  const parts = yearsOfServiceParts(joinedAt);
  if (!parts) return null;
  const unit = (n: number, singular: string, plural: string) =>
    `${n} ${n === 1 ? singular : plural}`;
  return `${unit(parts.years, "year", "years")}, ${unit(parts.months, "month", "months")}, ${unit(parts.days, "day", "days")}`;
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
    status: filters?.status,
    includeInactive:
      filters?.includeInactive === undefined
        ? undefined
        : String(filters.includeInactive),
    search: filters?.search,
  });
}

export function fetchUsersPage(filters: UsersPageFilters) {
  return apiGet<PaginatedResponse<UserListItem>>("/users", {
    departmentId: filters.departmentId,
    role: filters.role,
    status: filters.status,
    includeInactive:
      filters.includeInactive === undefined
        ? undefined
        : String(filters.includeInactive),
    search: filters.search,
    page: String(filters.page),
    limit: String(filters.limit),
  });
}

export function fetchUsersForExport(filters?: UsersFilters) {
  return apiGet<UserDetail[]>("/users/export", {
    departmentId: filters?.departmentId,
    role: filters?.role,
    search: filters?.search,
  });
}

/** Administrator login accounts for the dashboard switcher (not staff). */
export function fetchSystemAdmins() {
  return apiGet<UserListItem[]>("/users/system-admins");
}

export function fetchNextEmployeeId(status?: EmploymentStatus) {
  return apiGet<{ employeeId: string }>("/users/next-employee-id", {
    status: status ?? undefined,
  });
}

export function checkEmployeeIdAvailable(
  employeeId: string,
  excludeUserId?: string,
) {
  return apiGet<{
    employeeId: string;
    available: boolean;
    message?: string;
  }>("/users/check-employee-id", {
    employeeId,
    excludeUserId,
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

export type StaffImportResult = {
  imported: number;
  users: UserListItem[];
};

export function importStaffCsv(file: File, actorRole: Role) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("actorRole", actorRole);
  return apiPostFormData<StaffImportResult>("/users/import", formData);
}

export function updateUser(id: string, payload: StaffWritePayload) {
  return apiPatch<UserDetail>(`/users/${id}`, payload);
}

export function deleteUser(
  id: string,
  actorRole: Role,
  status: InactiveEmploymentStatus = "RESIGNED",
) {
  return apiDelete<UserListItem>(`/users/${id}`, { actorRole, status });
}

export function reactivateUser(
  id: string,
  actorRole: Role,
  status: ReactivateEmploymentStatus = "PERMANENT",
) {
  return apiPost<UserDetail>(`/users/${id}/reactivate`, { actorRole, status });
}
