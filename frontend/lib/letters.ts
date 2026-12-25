import { apiDelete, apiGet, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export type LetterType =
  | "APPOINTMENT"
  | "CONFIRMATION"
  | "APPRECIATION"
  | "PROMOTION"
  | "WARNING"
  | "CONTRACT"
  | "EXPERIENCE"
  | "OTHER";

export type StaffLetter = {
  id: string;
  type: LetterType;
  title: string;
  issuedAt: string;
  fileUrl: string | null;
  fileName: string;
  notes: string | null;
  userId: string;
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

export type CreateLetterPayload = {
  userId: string;
  type: LetterType;
  title: string;
  issuedAt: string;
  fileUrl?: string;
  fileName: string;
  notes?: string;
  uploadedById: string;
  actorRole: Role;
};

export const LETTER_TYPE_LABELS: Record<LetterType, string> = {
  APPOINTMENT: "Appointment",
  CONFIRMATION: "Confirmation",
  APPRECIATION: "Appreciation",
  PROMOTION: "Promotion",
  WARNING: "Warning",
  CONTRACT: "Contract",
  EXPERIENCE: "Experience",
  OTHER: "Other",
};

export const LETTER_TYPES = Object.keys(LETTER_TYPE_LABELS) as LetterType[];

export const LETTER_TYPE_BADGE: Record<LetterType, string> = {
  APPOINTMENT:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  CONFIRMATION:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  APPRECIATION:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  PROMOTION:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  WARNING:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  CONTRACT:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  EXPERIENCE:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  OTHER:
    "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/60 dark:text-slate-300 dark:border-slate-700",
};

export function fetchLetters(userId: string) {
  return apiGet<StaffLetter[]>("/letters", { userId });
}

export function fetchLetterFile(id: string) {
  return apiGet<{ id: string; fileName: string; fileUrl: string | null }>(
    `/letters/${id}/file`,
  );
}

export function createLetter(payload: CreateLetterPayload) {
  return apiPost<StaffLetter>("/letters", payload);
}

export function deleteLetter(id: string, actorRole: Role) {
  return apiDelete<StaffLetter>(`/letters/${id}`, { actorRole });
}
