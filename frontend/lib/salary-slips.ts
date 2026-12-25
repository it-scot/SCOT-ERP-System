import { apiDelete, apiGet, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export type SalarySlip = {
  id: string;
  userId: string;
  year: number;
  month: number;
  fileUrl: string | null;
  fileName: string;
  uploadedById: string;
  createdAt: string;
  updatedAt: string;
  uploadedBy: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    email: string;
    role: Role;
  };
};

export type SalarySlipUploadResult = SalarySlip & {
  replaced: boolean;
};

export type CreateSalarySlipPayload = {
  userId: string;
  year: number;
  month: number;
  fileUrl: string | null;
  fileName: string;
  uploadedById: string;
  actorRole: Role;
};

export const SALARY_MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
] as const;

export function salaryMonthLabel(month: number) {
  return SALARY_MONTHS.find((item) => item.value === month)?.label ?? "Month";
}

export function salaryYearOptions(now = new Date()) {
  const current = now.getFullYear();
  return Array.from({ length: 16 }, (_, index) => current - index);
}

/** Newest year first. Within a year, January through December. */
export function groupSalarySlips(slips: SalarySlip[]) {
  const byYear = new Map<number, SalarySlip[]>();
  for (const slip of slips) {
    const rows = byYear.get(slip.year) ?? [];
    rows.push(slip);
    byYear.set(slip.year, rows);
  }
  return [...byYear.entries()]
    .sort((left, right) => right[0] - left[0])
    .map(([year, rows]) => ({
      year,
      slips: [...rows].sort((left, right) => left.month - right.month),
    }));
}

export function fetchSalarySlips(userId: string, actorId: string, actorRole: Role) {
  return apiGet<SalarySlip[]>("/salary-slips", { userId, actorId, actorRole });
}

export function fetchSalarySlipFile(id: string, actorId: string) {
  return apiGet<{ id: string; fileName: string; fileUrl: string }>(
    `/salary-slips/${id}/file`,
    undefined,
    { actorUserId: actorId },
  );
}

export function createSalarySlip(payload: CreateSalarySlipPayload) {
  return apiPost<SalarySlipUploadResult>("/salary-slips", payload);
}

export function deleteSalarySlip(id: string, actorUserId: string, actorRole: Role) {
  return apiDelete<{ id: string; deleted: boolean }>(`/salary-slips/${id}`, {
    actorUserId,
    actorRole,
  });
}
