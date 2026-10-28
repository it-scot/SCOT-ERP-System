import { apiGet } from "@/lib/api";

export type Department = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  isActive: boolean;
};

export function fetchDepartments() {
  return apiGet<Department[]>("/departments");
}
