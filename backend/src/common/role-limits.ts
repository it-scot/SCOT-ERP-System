import { EmploymentStatus, Role } from '@prisma/client';

/** Staff-assignable roles that can have a headcount limit (not system admins). */
export const STAFF_LIMIT_ROLES: Role[] = [
  Role.CEO,
  Role.COO,
  Role.CFO,
  Role.CAO,
  Role.HOD,
  Role.DEPUTY_HOD,
  Role.EMPLOYEE,
];

export const STAFF_LIMIT_ROLE_SET = new Set<Role>(STAFF_LIMIT_ROLES);

/** Soft-deleted / exited statuses do not count toward role limits. */
export const INACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

/** Soft-deleted statuses do not count toward role limits. */
export const ACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.PERMANENT,
  EmploymentStatus.PROBATION,
  EmploymentStatus.CONTRACT,
  EmploymentStatus.INTERN,
  EmploymentStatus.TRAINEE,
  EmploymentStatus.ACTIVE,
  EmploymentStatus.ON_LEAVE,
];

/** Default maxCount: number or null (unlimited). */
export const DEFAULT_ROLE_LIMITS: ReadonlyArray<{
  role: Role;
  maxCount: number | null;
}> = [
  { role: Role.CEO, maxCount: 1 },
  { role: Role.COO, maxCount: 1 },
  { role: Role.CFO, maxCount: 1 },
  { role: Role.CAO, maxCount: 1 },
  { role: Role.HOD, maxCount: null },
  { role: Role.DEPUTY_HOD, maxCount: null },
  { role: Role.EMPLOYEE, maxCount: null },
];

export function isStaffLimitRole(role: Role): boolean {
  return STAFF_LIMIT_ROLE_SET.has(role);
}

export function roleLimitLabel(role: Role): string {
  switch (role) {
    case Role.CEO:
      return 'CEO';
    case Role.COO:
      return 'COO';
    case Role.CFO:
      return 'CFO';
    case Role.CAO:
      return 'CAO';
    case Role.HOD:
      return 'HOD';
    case Role.DEPUTY_HOD:
      return 'Deputy HOD';
    case Role.EMPLOYEE:
      return 'Employee';
    default:
      return role;
  }
}
