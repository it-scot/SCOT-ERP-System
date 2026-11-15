import type { DashboardView } from "@/lib/dashboard-view";
import type { Role } from "@/lib/users";

/** Reserved administrator login emails — not staff. */
export const SYSTEM_ADMIN_EMAILS = [
  "hr@scot.lk",
  "it@scot.lk",
  "admin@scot.lk",
  "di@scot.lk", // legacy DI alias — still reserved
] as const;

export const SYSTEM_ADMIN_EMAIL_SET = new Set<string>(
  SYSTEM_ADMIN_EMAILS.map((email) => email.toLowerCase()),
);

export const SYSTEM_ADMIN_ROLES = new Set<Role>(["HR", "DI", "ADMIN_LOGISTICS"]);

export const SYSTEM_ADMIN_VIEWS: DashboardView[] = ["HR", "DI", "ADMIN_LOGISTICS"];

export function isSystemAdminEmail(email: string): boolean {
  return SYSTEM_ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}

export function isSystemAdminRole(role: Role): boolean {
  return SYSTEM_ADMIN_ROLES.has(role);
}

export function isSystemAdminView(view: string): boolean {
  return SYSTEM_ADMIN_VIEWS.includes(view as DashboardView);
}
