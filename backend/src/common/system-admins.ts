import { Role } from '@prisma/client';

/**
 * Reserved administrator login emails — not staff/employee records.
 * DI primary is it@scot.lk; di@scot.lk is kept as a legacy alias (blocked from staff).
 */
export const SYSTEM_ADMIN_ACCOUNTS = [
  { email: 'hr@scot.lk', role: Role.HR, label: 'HR Administrator' },
  { email: 'it@scot.lk', role: Role.DI, label: 'DI Administrator' },
  {
    email: 'admin@scot.lk',
    role: Role.ADMIN_LOGISTICS,
    label: 'Admin & Logistics',
  },
] as const;

/** All emails that must never be created/imported as staff. */
export const SYSTEM_ADMIN_EMAILS = new Set<string>([
  ...SYSTEM_ADMIN_ACCOUNTS.map((a) => a.email),
  'di@scot.lk', // legacy DI login — still reserved
]);

export const SYSTEM_ADMIN_ROLES = new Set<Role>([
  Role.HR,
  Role.DI,
  Role.ADMIN_LOGISTICS,
]);

export function isSystemAdminEmail(email: string): boolean {
  return SYSTEM_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export function isSystemAdminRole(role: Role): boolean {
  return SYSTEM_ADMIN_ROLES.has(role);
}
