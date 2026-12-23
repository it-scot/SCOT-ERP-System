import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Role } from "@/lib/users";

export type CampusNewsItem = {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  imageFileName: string | null;
  externalUrl: string | null;
  publishedAt: string;
  endsAt: string | null;
  publisherRole: Role;
  department: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
};

export type CampusNewsPage = {
  items: CampusNewsItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type NewsWritePayload = {
  actorUserId: string;
  actorRole: Role;
  title: string;
  description: string;
  imageUrl: string;
  imageFileName: string;
  externalUrl?: string;
  publishedAt: string;
  endsAt?: string | null;
};

export function fetchCampusNews(page = 1, limit = 6) {
  return apiGet<CampusNewsPage>("/news", {
    page: String(page),
    limit: String(limit),
  });
}

export function createCampusNews(payload: NewsWritePayload) {
  return apiPost<CampusNewsItem>("/news", payload);
}

export function updateCampusNews(id: string, payload: Partial<NewsWritePayload> & {
  actorUserId: string;
  actorRole: Role;
}) {
  return apiPatch<CampusNewsItem>(`/news/${id}`, payload);
}

export function deleteCampusNews(id: string, actorUserId: string, actorRole: Role) {
  return apiDelete<{ id: string; deleted: boolean }>(`/news/${id}`, {
    actorUserId,
    actorRole,
  });
}

export function newsAgeDays(publishedAt: string, today: string) {
  const start = new Date(`${publishedAt}T12:00:00+05:30`).getTime();
  const end = new Date(`${today}T12:00:00+05:30`).getTime();
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

export function newsBadge(item: CampusNewsItem, now = Date.now()) {
  const week = 7 * 86_400_000;
  if (item.edited && now - new Date(item.updatedAt).getTime() <= week) {
    return "UPDATED" as const;
  }
  const published = new Date(`${item.publishedAt}T12:00:00+05:30`).getTime();
  if (!item.edited && now - published <= week) {
    return "NEW" as const;
  }
  return null;
}

export function newsFadeClass(ageDays: number) {
  if (ageDays > 45) return "opacity-60 saturate-50";
  if (ageDays > 21) return "opacity-75 saturate-[0.7]";
  if (ageDays > 7) return "opacity-90";
  return "";
}

export function newsIsEnded(endsAt: string | null | undefined, today: string) {
  return Boolean(endsAt && today >= endsAt);
}

export function newsCardClass(item: CampusNewsItem, today: string) {
  if (newsIsEnded(item.endsAt, today)) return "opacity-55 grayscale saturate-50";
  return newsFadeClass(newsAgeDays(item.publishedAt, today));
}

export function isMarketingHod(
  user:
    | {
        role: Role;
        department?: { name?: string | null; code?: string | null } | null;
      }
    | null
    | undefined,
) {
  if (!user || user.role !== "HOD") return false;
  const name = user.department?.name?.trim().toLowerCase() ?? "";
  const code = user.department?.code?.trim().toUpperCase() ?? "";
  return name.includes("marketing") || code === "MKT";
}

export function newsPublisherDepartment(role: Role | undefined, fallback?: string | null) {
  if (role === "HR") return "HR Department";
  if (role === "DI") return "Digital Infrastructure";
  if (role === "ADMIN_LOGISTICS") return "Admin Department";
  if (role === "HOD") return "Marketing Department";
  return fallback?.trim() || "SCOT Campus";
}
