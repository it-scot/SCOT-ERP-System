import { apiGet, apiPatch, apiPost, type PaginatedResponse } from "@/lib/api";
import type { Role } from "@/lib/users";

export type PolicyStatus = "PENDING" | "APPROVED" | "REJECTED";

export type PolicyType = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt?: string;
  _count?: { policies: number };
};

export type PolicyPerson = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  employeeId: string | null;
  role: Role;
};

export type PolicyDocument = {
  id: string;
  typeId: string;
  title: string;
  description: string | null;
  version: number;
  status: PolicyStatus;
  fileUrl?: string | null;
  fileName: string;
  uploadedById: string;
  reviewedById: string | null;
  rejectionReason: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  type: { id: string; name: string; isActive: boolean };
  uploadedBy: PolicyPerson;
  reviewedBy: PolicyPerson | null;
};

export type PolicyVersionsResponse = {
  type: { id: string; name: string; isActive: boolean };
  currentVersionId: string | null;
  versions: PolicyDocument[];
};

export type CreatePolicyPayload = {
  actorUserId: string;
  actorRole: Role;
  typeId?: string;
  typeName?: string;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
};

export const POLICY_STATUS_LABELS: Record<PolicyStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export function policyStatusBadgeClass(status: PolicyStatus) {
  switch (status) {
    case "PENDING":
      return "bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-3 py-1 text-xs font-medium dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
    case "APPROVED":
      return "bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-3 py-1 text-xs font-medium dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
    case "REJECTED":
      return "bg-rose-50 text-rose-700 border border-rose-200 rounded-full px-3 py-1 text-xs font-medium dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800";
  }
}

export function fetchPolicyTypes() {
  return apiGet<PolicyType[]>("/policies/types");
}

export function createPolicyType(payload: {
  name: string;
  actorUserId: string;
  actorRole: Role;
}) {
  return apiPost<PolicyType>("/policies/types", payload);
}

export function fetchPolicies(params: {
  actorUserId: string;
  actorRole: Role;
  status?: PolicyStatus;
  typeId?: string;
}) {
  return apiGet<PolicyDocument[]>("/policies", params);
}

export function fetchPoliciesPage(params: {
  actorUserId: string;
  actorRole: Role;
  status?: PolicyStatus;
  typeId?: string;
  page: number;
  limit: number;
}) {
  return apiGet<PaginatedResponse<PolicyDocument>>("/policies", {
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    status: params.status,
    typeId: params.typeId,
    page: String(params.page),
    limit: String(params.limit),
  });
}

export function fetchPendingPolicies(actorUserId: string, actorRole: Role) {
  return apiGet<PolicyDocument[]>("/policies/pending", { actorUserId, actorRole });
}

export function fetchPolicy(id: string, actorUserId: string, actorRole: Role) {
  return apiGet<PolicyDocument>(`/policies/${id}`, { actorUserId, actorRole });
}

export function fetchPolicyVersions(
  typeId: string,
  actorUserId: string,
  actorRole: Role,
) {
  return apiGet<PolicyVersionsResponse>(`/policies/by-type/${typeId}`, {
    actorUserId,
    actorRole,
  });
}

export function uploadPolicy(payload: CreatePolicyPayload) {
  return apiPost<PolicyDocument>("/policies", payload);
}

export function approvePolicy(
  id: string,
  payload: { actorUserId: string; actorRole: Role },
) {
  return apiPatch<PolicyDocument>(`/policies/${id}/approve`, payload);
}

export function rejectPolicy(
  id: string,
  payload: { actorUserId: string; actorRole: Role; reason: string },
) {
  return apiPatch<PolicyDocument>(`/policies/${id}/reject`, payload);
}

export async function downloadPolicyFile(
  policy: Pick<PolicyDocument, "id" | "fileName"> & { fileUrl?: string | null },
  actor?: { actorUserId: string; actorRole: Role },
) {
  let fileUrl = policy.fileUrl ?? "";
  let fileName = policy.fileName || "policy.pdf";
  if (!fileUrl) {
    if (!actor?.actorUserId || !actor.actorRole) {
      throw new Error("Could not download this policy");
    }
    const full = await fetchPolicy(policy.id, actor.actorUserId, actor.actorRole);
    fileUrl = full.fileUrl ?? "";
    fileName = full.fileName || fileName;
  }
  if (!fileUrl) {
    throw new Error("This policy file is not available");
  }
  const anchor = document.createElement("a");
  anchor.href = fileUrl;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/** Deep-link to a policy detail drawer. Does not set a type filter on the list. */
export function policyHref(policyId?: string | null) {
  if (!policyId) return "/policies";
  return `/policies?id=${policyId}`;
}

/** Relative time for policy cards (e.g. "2 days ago"). */
export function formatPolicyRelativeTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;
  if (abs < minute) return "just now";
  if (abs < hour) return rtf.format(Math.round(diffMs / minute), "minute");
  if (abs < day) return rtf.format(Math.round(diffMs / hour), "hour");
  if (abs < week) return rtf.format(Math.round(diffMs / day), "day");
  if (abs < month) return rtf.format(Math.round(diffMs / week), "week");
  if (abs < year) return rtf.format(Math.round(diffMs / month), "month");
  return rtf.format(Math.round(diffMs / year), "year");
}

export type PolicyTypeCardModel = {
  typeId: string;
  typeName: string;
  versions: PolicyDocument[];
  versionCount: number;
  latestApproved: PolicyDocument | null;
  /** Best document to open in the drawer (approved preferred, else newest). */
  openDocument: PolicyDocument | null;
  /** Headline status for the card badge. */
  status: PolicyStatus | null;
  lastUpdatedAt: string | null;
};

export function buildPolicyTypeCards(
  types: PolicyType[],
  documents: PolicyDocument[],
): PolicyTypeCardModel[] {
  const byType = new Map<string, PolicyDocument[]>();
  for (const doc of documents) {
    const list = byType.get(doc.typeId) ?? [];
    list.push(doc);
    byType.set(doc.typeId, list);
  }

  const typeIds = new Set<string>([
    ...types.map((type) => type.id),
    ...documents.map((doc) => doc.typeId),
  ]);

  const cards: PolicyTypeCardModel[] = [];
  for (const typeId of typeIds) {
    const typeMeta =
      types.find((type) => type.id === typeId) ??
      documents.find((doc) => doc.typeId === typeId)?.type;
    if (!typeMeta) continue;

    const versions = (byType.get(typeId) ?? [])
      .slice()
      .sort((a, b) => b.version - a.version);
    const latestApproved =
      versions.find((doc) => doc.status === "APPROVED") ?? null;
    const openDocument = latestApproved ?? versions[0] ?? null;
    const status: PolicyStatus | null = versions.some((doc) => doc.status === "PENDING")
      ? "PENDING"
      : latestApproved
        ? "APPROVED"
        : versions.some((doc) => doc.status === "REJECTED")
          ? "REJECTED"
          : null;
    const lastUpdatedAt = versions.reduce<string | null>((latest, doc) => {
      const stamp = doc.updatedAt || doc.createdAt;
      if (!latest) return stamp;
      return new Date(stamp).getTime() > new Date(latest).getTime() ? stamp : latest;
    }, null);

    cards.push({
      typeId,
      typeName: typeMeta.name,
      versions,
      versionCount: versions.length,
      latestApproved,
      openDocument,
      status,
      lastUpdatedAt,
    });
  }

  return cards.sort((a, b) => a.typeName.localeCompare(b.typeName));
}
