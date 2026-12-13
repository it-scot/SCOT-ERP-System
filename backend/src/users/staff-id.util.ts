import { EmploymentStatus } from '@prisma/client';

/** Permanent-style Staff IDs: 56, 137 */
export const NUMERIC_STAFF_ID_PATTERN = /^\d+$/;
/** Temporary Staff IDs: T1, T2, T11 */
export const TEMPORARY_STAFF_ID_PATTERN = /^T\d+$/;
/** Either format */
export const STAFF_ID_PATTERN = /^(\d+|T\d+)$/;

const TEMPORARY_STATUSES = new Set<EmploymentStatus>([
  EmploymentStatus.CONTRACT,
  EmploymentStatus.INTERN,
  EmploymentStatus.TRAINEE,
]);

/** Exited staff may keep either numeric or temporary Staff IDs. */
const EXITED_STATUSES = new Set<EmploymentStatus>([
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
]);

/** Intern / Trainee / Contract use T# Staff IDs; Permanent/Probation/etc. use numbers. */
export function usesTemporaryStaffId(status: EmploymentStatus): boolean {
  return TEMPORARY_STATUSES.has(status);
}

/** Resigned / Terminated / Dismissed accept both numeric and T# Staff IDs. */
export function allowsEitherStaffIdFormat(status: EmploymentStatus): boolean {
  return EXITED_STATUSES.has(status);
}

export function isValidStaffIdFormat(value: string): boolean {
  return STAFF_ID_PATTERN.test(value.trim());
}

export function staffIdMatchesStatus(
  employeeId: string,
  status: EmploymentStatus,
): boolean {
  const id = employeeId.trim().toUpperCase();
  if (allowsEitherStaffIdFormat(status)) return STAFF_ID_PATTERN.test(id);
  if (usesTemporaryStaffId(status)) return TEMPORARY_STAFF_ID_PATTERN.test(id);
  return NUMERIC_STAFF_ID_PATTERN.test(id);
}

export function staffIdStatusMismatchMessage(status: EmploymentStatus): string {
  if (usesTemporaryStaffId(status)) {
    return 'Temporary Staff ID must look like T1, T2, T11 for Intern / Trainee / Contract';
  }
  if (allowsEitherStaffIdFormat(status)) {
    return 'Staff ID must be digits (56) or temporary T# (T1) for Resigned / Terminated / Dismissed';
  }
  return 'Staff ID must be numbers only for this employment status';
}

export function normalizeStaffIdInput(raw: string): string {
  return raw.trim().toUpperCase();
}
