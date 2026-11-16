import { apiGet, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export type Designation = {
  id: string;
  name: string;
  isCustom: boolean;
  isActive: boolean;
};

export function fetchDesignations() {
  return apiGet<Designation[]>("/designations");
}

export function createDesignation(name: string, actorRole: Role) {
  return apiPost<Designation>("/designations", { name, actorRole });
}
