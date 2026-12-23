import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  approvePolicy,
  createPolicyType,
  fetchPendingPolicies,
  fetchPolicies,
  fetchPoliciesPage,
  fetchPolicy,
  fetchPolicyTypes,
  fetchPolicyVersions,
  rejectPolicy,
  uploadPolicy,
  type CreatePolicyPayload,
  type PolicyStatus,
} from "@/lib/policies";
import type { Role } from "@/lib/users";

export const policyKeys = {
  all: ["policies"] as const,
  types: ["policies", "types"] as const,
  list: (actorUserId: string, status?: string, typeId?: string) =>
    ["policies", "list", actorUserId, status ?? "all", typeId ?? "all"] as const,
  page: (
    actorUserId: string,
    page: number,
    limit: number,
    status?: string,
    typeId?: string,
  ) =>
    ["policies", "page", actorUserId, page, limit, status ?? "all", typeId ?? "all"] as const,
  pending: (actorUserId: string) => ["policies", "pending", actorUserId] as const,
  detail: (id: string) => ["policies", "detail", id] as const,
  versions: (typeId: string, actorUserId: string) =>
    ["policies", "versions", typeId, actorUserId] as const,
};

export function usePolicyTypes() {
  return useQuery({
    queryKey: policyKeys.types,
    queryFn: fetchPolicyTypes,
  });
}

export function usePolicies(
  actorUserId: string | null | undefined,
  actorRole: Role | null | undefined,
  filters?: { status?: PolicyStatus; typeId?: string },
) {
  return useQuery({
    queryKey: policyKeys.list(
      actorUserId ?? "",
      filters?.status,
      filters?.typeId,
    ),
    queryFn: () =>
      fetchPolicies({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        status: filters?.status,
        typeId: filters?.typeId,
      }),
    enabled: Boolean(actorUserId && actorRole),
    refetchInterval: 30_000,
  });
}

export function usePoliciesPage(
  actorUserId: string | null | undefined,
  actorRole: Role | null | undefined,
  filters: { page: number; limit: number; status?: PolicyStatus; typeId?: string },
) {
  return useQuery({
    queryKey: policyKeys.page(
      actorUserId ?? "",
      filters.page,
      filters.limit,
      filters.status,
      filters.typeId,
    ),
    queryFn: () =>
      fetchPoliciesPage({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        status: filters.status,
        typeId: filters.typeId,
        page: filters.page,
        limit: filters.limit,
      }),
    enabled: Boolean(actorUserId && actorRole),
    refetchInterval: 30_000,
    placeholderData: (previous) => previous,
  });
}

export function usePendingPolicies(
  actorUserId: string | null | undefined,
  actorRole: Role | null | undefined,
) {
  return useQuery({
    queryKey: policyKeys.pending(actorUserId ?? ""),
    queryFn: () => fetchPendingPolicies(actorUserId!, actorRole!),
    enabled: Boolean(actorUserId && actorRole === "COO"),
    refetchInterval: 30_000,
  });
}

export function usePolicy(
  id: string | null | undefined,
  actorUserId: string | null | undefined,
  actorRole: Role | null | undefined,
) {
  return useQuery({
    queryKey: policyKeys.detail(id ?? ""),
    queryFn: () => fetchPolicy(id!, actorUserId!, actorRole!),
    enabled: Boolean(id && actorUserId && actorRole),
  });
}

export function usePolicyVersions(
  typeId: string | null | undefined,
  actorUserId: string | null | undefined,
  actorRole: Role | null | undefined,
) {
  return useQuery({
    queryKey: policyKeys.versions(typeId ?? "", actorUserId ?? ""),
    queryFn: () => fetchPolicyVersions(typeId!, actorUserId!, actorRole!),
    enabled: Boolean(typeId && actorUserId && actorRole),
  });
}

function invalidatePolicies(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: policyKeys.all });
  void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
}

export function useCreatePolicyType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPolicyType,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: policyKeys.types });
      toast.success("Policy type added");
    },
    onError: (error: Error) => toast.error(error.message || "Could not add type"),
  });
}

export function useUploadPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePolicyPayload) => uploadPolicy(payload),
    onSuccess: () => {
      invalidatePolicies(queryClient);
      toast.success("Policy uploaded — awaiting COO approval");
    },
    onError: (error: Error) => toast.error(error.message || "Upload failed"),
  });
}

export function useApprovePolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
    }) => approvePolicy(id, { actorUserId, actorRole }),
    onSuccess: () => {
      invalidatePolicies(queryClient);
      toast.success("Policy approved");
    },
    onError: (error: Error) => toast.error(error.message || "Approve failed"),
  });
}

export function useRejectPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
      reason,
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
      reason: string;
    }) => rejectPolicy(id, { actorUserId, actorRole, reason }),
    onSuccess: () => {
      invalidatePolicies(queryClient);
      toast.success("Policy rejected");
    },
    onError: (error: Error) => toast.error(error.message || "Reject failed"),
  });
}
