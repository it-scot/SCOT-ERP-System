export type DashboardView =
  | "EMPLOYEE"
  | "HOD"
  | "HR"
  | "ADMIN_LOGISTICS"
  | "DI"
  | "COO";

export const DASHBOARD_VIEWS: DashboardView[] = [
  "EMPLOYEE",
  "HOD",
  "HR",
  "ADMIN_LOGISTICS",
  "DI",
  "COO",
];

export const DASHBOARD_VIEW_KEY = "scot-dashboard-view";
export const DASHBOARD_ACTOR_IDS_KEY = "scot-dashboard-actor-ids";

export type DashboardWorkspace = {
  label: string;
  shortLabel: string;
  headerTitle: string;
  eyebrow: string;
  email: string;
  lookupEmails: string[];
  employeeId?: string;
};

export const DASHBOARD_WORKSPACES: Record<DashboardView, DashboardWorkspace> = {
  EMPLOYEE: {
    label: "Employee Dashboard",
    shortLabel: "Employee",
    headerTitle: "Employee Dashboard",
    eyebrow: "Employee",
    email: "kasun.rathnayake@scot.lk",
    lookupEmails: [
      "kasun.rathnayake@scot.lk",
      "krishan@scot.lk",
      "employee.marketing@scot.lk",
      "employee.me@scot.lk",
    ],
  },
  HOD: {
    label: "HOD Dashboard",
    shortLabel: "HOD",
    headerTitle: "Employee Dashboard",
    eyebrow: "Head of Department",
    email: "hod.test@scot.lk",
    lookupEmails: ["hod.test@scot.lk", "adam@scot.lk", "hod.finance@scot.lk"],
  },
  HR: {
    label: "HR Dashboard",
    shortLabel: "HR",
    headerTitle: "HR Dashboard",
    eyebrow: "Human Resources",
    email: "hr@scot.lk",
    lookupEmails: ["hr@scot.lk", "hr.test@scot.lk"],
  },
  ADMIN_LOGISTICS: {
    label: "Admin & Logistics Dashboard",
    shortLabel: "Admin & Logistics",
    headerTitle: "Admin & Logistics",
    eyebrow: "Campus Operations",
    email: "admin@scot.lk",
    lookupEmails: ["admin@scot.lk", "admin.test@scot.lk"],
  },
  DI: {
    label: "DI Dashboard",
    shortLabel: "DI",
    headerTitle: "Digital Infrastructure",
    eyebrow: "Campus Systems",
    email: "it@scot.lk",
    lookupEmails: ["it@scot.lk", "di@scot.lk", "di.test@scot.lk"],
  },
  COO: {
    label: "COO Dashboard",
    shortLabel: "COO",
    headerTitle: "COO Dashboard",
    eyebrow: "Chief Operating Officer",
    email: "coo@scot.lk",
    lookupEmails: ["coo@scot.lk"],
  },
};

/** Dev switcher entries for each testable employee identity. */
export type EmployeeSwitcherProfile = {
  key: string;
  label: string;
  shortLabel: string;
  email: string;
  employeeId: string;
  department: string;
};

export const EMPLOYEE_SWITCHER_PROFILES: EmployeeSwitcherProfile[] = [
  {
    key: "me",
    label: "Employee · Mechanical Engineering",
    shortLabel: "Employee ME",
    email: "employee.me@scot.lk",
    employeeId: "406",
    department: "Mechanical Engineering",
  },
  {
    key: "me-kasun",
    label: "Employee · Kasun",
    shortLabel: "Employee Kasun",
    email: "kasun.rathnayake@scot.lk",
    employeeId: "167",
    department: "Mechanical Engineering",
  },
  {
    key: "marketing",
    label: "Employee · Marketing",
    shortLabel: "Employee Marketing",
    email: "employee.marketing@scot.lk",
    employeeId: "405",
    department: "Marketing",
  },
  {
    key: "librarian-harshani",
    label: "Librarian · Harshani (Emp 147)",
    shortLabel: "Harshani · Library",
    email: "harshani@scot.lk",
    employeeId: "147",
    department: "Library",
  },
];

/** Harshani (Employee No 147) is the Campus Librarian with access to Manage Library. */
export function isLibrarianUser(
  user?: { employeeId?: string | null; email?: string | null } | null,
): boolean {
  const emp = (user?.employeeId ?? "").trim().replace(/^0+/, "");
  return emp === "147";
}

export function findEmployeeSwitcherProfile(user?: {
  email?: string | null;
  employeeId?: string | null;
} | null) {
  if (!user) return EMPLOYEE_SWITCHER_PROFILES[0]!;
  const email = user.email?.toLowerCase() ?? "";
  const byEmail = EMPLOYEE_SWITCHER_PROFILES.find(
    (profile) => profile.email.toLowerCase() === email,
  );
  if (byEmail) return byEmail;
  const byStaffId = EMPLOYEE_SWITCHER_PROFILES.find(
    (profile) => profile.employeeId === user.employeeId,
  );
  return byStaffId ?? EMPLOYEE_SWITCHER_PROFILES[0]!;
}

/** Dev switcher entries for each testable HOD identity. */
export type HodSwitcherProfile = {
  key: string;
  label: string;
  shortLabel: string;
  email: string;
  employeeId: string;
  department: string;
};

export const HOD_SWITCHER_PROFILES: HodSwitcherProfile[] = [
  {
    key: "me",
    label: "HOD · Mechanical Engineering",
    shortLabel: "HOD ME",
    email: "hod.test@scot.lk",
    employeeId: "41",
    department: "Mechanical Engineering",
  },
  {
    key: "marketing",
    label: "HOD · Marketing",
    shortLabel: "HOD Marketing",
    email: "adam@scot.lk",
    employeeId: "175",
    department: "Marketing",
  },
  {
    key: "finance",
    label: "HOD · Finance",
    shortLabel: "HOD Finance",
    email: "hod.finance@scot.lk",
    employeeId: "404",
    department: "Finance",
  },
];

export function findHodSwitcherProfile(user?: {
  email?: string | null;
  employeeId?: string | null;
} | null) {
  if (!user) return HOD_SWITCHER_PROFILES[0]!;
  const email = user.email?.toLowerCase() ?? "";
  const byEmail = HOD_SWITCHER_PROFILES.find(
    (profile) => profile.email.toLowerCase() === email,
  );
  if (byEmail) return byEmail;
  const byStaffId = HOD_SWITCHER_PROFILES.find(
    (profile) => profile.employeeId === user.employeeId,
  );
  return byStaffId ?? HOD_SWITCHER_PROFILES[0]!;
}

/** @deprecated Use DASHBOARD_WORKSPACES — kept for existing imports. */
export const VIEW_PROFILES = DASHBOARD_WORKSPACES;

export const LETTER_UPLOAD_VIEWS = new Set<DashboardView>([
  "HR",
  "ADMIN_LOGISTICS",
  "DI",
]);

export function canUploadLetters(view: DashboardView) {
  return LETTER_UPLOAD_VIEWS.has(view);
}

export function isAdminDashboard(view: DashboardView) {
  return LETTER_UPLOAD_VIEWS.has(view);
}

/** Create / edit / delete staff — HR and DI only (Admin is view-only directory). */
export function canManageStaff(view: DashboardView) {
  return view === "HR" || view === "DI";
}

/** Upload limits (photo/document MB) — DI Settings only. */
export function canManageUploadLimits(view: DashboardView) {
  return view === "DI";
}

/** Campus logo — DI Settings only. */
export function canManageCampusLogo(view: DashboardView) {
  return view === "DI";
}

/** Role headcount limits — DI and HR Settings. */
export function canManageRoleLimits(view: DashboardView) {
  return view === "DI" || view === "HR";
}

/** Working shifts — HR Settings only. */
export function canManageWorkingShifts(view: DashboardView) {
  return view === "HR";
}

/** OT punch confirmation interval — HR Settings only. */
export function canManageOtSettings(view: DashboardView) {
  return view === "HR";
}

/** Campus holiday calendar (HR & DI managed, shown on Bookings Month view). */
export function canManageCampusHolidays(view: DashboardView) {
  return view === "HR" || view === "DI";
}

/** Onboarding/Offboarding — HR, DI, Admin & Logistics, HOD, and COO. */
export function canAccessRecruitment(view: DashboardView) {
  return (
    view === "HR" ||
    view === "DI" ||
    view === "ADMIN_LOGISTICS" ||
    view === "HOD" ||
    view === "COO"
  );
}

/** Booking lead times — DI Settings only. */
export function canManageBookingLeadTimes(view: DashboardView) {
  return view === "DI";
}

/** Classroom catalog (name, building, seats, built-in facilities, active) — DI and Admin & Logistics. */
export function canManageClassrooms(view: DashboardView) {
  return view === "DI" || view === "ADMIN_LOGISTICS";
}

/** Whether Settings has any editable sections for this dashboard. */
export function hasSettingsSections(view: DashboardView) {
  return (
    canManageUploadLimits(view) ||
    canManageCampusLogo(view) ||
    canManageRoleLimits(view) ||
    canManageWorkingShifts(view) ||
    canManageOtSettings(view) ||
    canManageBookingLeadTimes(view)
  );
}

export function isStaffDashboard(view: DashboardView) {
  return view === "EMPLOYEE" || view === "HOD";
}

/** Leave Approvals (supervisor queue) or HR Leave register. */
export function canAccessLeaveApprovals(view: DashboardView) {
  return (
    view === "EMPLOYEE" ||
    view === "HOD" ||
    view === "COO" ||
    view === "HR"
  );
}

/** Personal employee modules (profile, attendance, leaves, tasks, my assets) — staff + COO. */
export function canAccessEmployeeSelfService(view: DashboardView) {
  return view === "EMPLOYEE" || view === "HOD" || view === "COO";
}

/** Classroom/facility bookings (Booking + My Bookings). All Bookings stays Admin & Logistics only. */
export function canAccessBookings(view: DashboardView) {
  return (
    view === "EMPLOYEE" ||
    view === "HOD" ||
    view === "COO" ||
    view === "HR" ||
    view === "DI" ||
    view === "ADMIN_LOGISTICS"
  );
}

/**
 * Admin-style booking ops on the schedule (filter by user, cancel any booking).
 * All Bookings list remains Admin & Logistics only.
 */
export function canManageBookingOps(view: DashboardView) {
  return view === "ADMIN_LOGISTICS" || view === "HR" || view === "DI";
}

/** Evaluation placeholder — visible on every dashboard (role-based content later). */
export function canSeeEvaluation(view: DashboardView) {
  return DASHBOARD_VIEWS.includes(view);
}

/** Requests and resignation queues for staff and the offboarding departments. */
export function canSeeRequests(view: DashboardView) {
  return (
    view === "EMPLOYEE" ||
    view === "HOD" ||
    view === "COO" ||
    view === "HR" ||
    view === "DI" ||
    view === "ADMIN_LOGISTICS"
  );
}

export function isDashboardView(value: string | null): value is DashboardView {
  return DASHBOARD_VIEWS.includes(value as DashboardView);
}

export function readStoredActorIds(): Partial<Record<DashboardView, string>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DASHBOARD_ACTOR_IDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<DashboardView, string>>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeStoredActorIds(ids: Partial<Record<DashboardView, string>>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DASHBOARD_ACTOR_IDS_KEY, JSON.stringify(ids));
}

export function writeStoredActorId(view: DashboardView, id: string) {
  writeStoredActorIds({ ...readStoredActorIds(), [view]: id });
}

export type SwitcherMatch = {
  id: string;
  email: string;
  employeeId?: string | null;
  role?: string;
};

export function bindSwitcherActor(user: SwitcherMatch, previousEmail?: string | null) {
  const stored = readStoredActorIds();
  const next = { ...stored };
  const emails = [user.email, previousEmail]
    .filter((email): email is string => Boolean(email))
    .map((email) => email.toLowerCase());

  for (const view of DASHBOARD_VIEWS) {
    const workspace = DASHBOARD_WORKSPACES[view];
    const roleAllowed =
      view === "EMPLOYEE"
        ? !user.role || (user.role !== "HR" && user.role !== "DI" && user.role !== "ADMIN_LOGISTICS")
        : user.role === view;
    if (!roleAllowed) continue;
    const matched =
      stored[view] === user.id ||
      workspace.lookupEmails.some((email) => emails.includes(email.toLowerCase())) ||
      (Boolean(workspace.employeeId) && user.employeeId === workspace.employeeId) ||
      (view !== "EMPLOYEE" && user.role === view);
    if (matched) next[view] = user.id;
  }

  writeStoredActorIds(next);
}
