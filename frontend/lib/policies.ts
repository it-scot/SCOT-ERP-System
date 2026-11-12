import { apiGet, apiPatch, apiPost } from "@/lib/api";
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
  fileUrl: string;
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

export function downloadPolicyFile(policy: Pick<PolicyDocument, "fileUrl" | "fileName">) {
  const anchor = document.createElement("a");
  anchor.href = policy.fileUrl;
  anchor.download = policy.fileName || "policy.pdf";
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function policyHref(policyId?: string | null, typeId?: string | null) {
  const params = new URLSearchParams();
  if (policyId) params.set("id", policyId);
  if (typeId) params.set("type", typeId);
  const qs = params.toString();
  return qs ? `/policies?${qs}` : "/policies";
}
