import { apiGet, apiPut } from "@/lib/api";
import type { Role } from "@/lib/users";

/** Staff roles that appear in Role Limits settings (not system admins). */
export const STAFF_LIMIT_ROLES: Role[] = [
  "CEO",
  "COO",
  "CFO",
  "CAO",
  "HOD",
  "DEPUTY_HOD",
  "EMPLOYEE",
];

export type RoleLimitItem = {
  role: Role;
  maxCount: number | null;
  unlimited: boolean;
  activeCount: number;
};

export type UpdateRoleLimitsPayload = {
  limits: Array<{ role: Role; maxCount: number | null }>;
  actorRole: Role;
};

export function fetchRoleLimits() {
  return apiGet<RoleLimitItem[]>("/settings/role-limits");
}

export function putRoleLimits(payload: UpdateRoleLimitsPayload) {
  return apiPut<RoleLimitItem[]>("/settings/role-limits", payload);
}
