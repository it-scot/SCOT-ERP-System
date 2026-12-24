import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { assetKeys } from "@/hooks/use-assets";
import { notificationKeys } from "@/hooks/use-notifications";
import { userKeys } from "@/hooks/use-users";
import {
  assignOnboardingAsset,
  cancelOnboarding,
  completePublicOnboarding,
  confirmOnboarding,
  createOnboardingInvite,
  deleteOnboarding,
  deletePublicOnboardingDocument,
  enrollOnboarding,
  fetchOnboardingDetail,
  fetchOnboardingList,
  fetchPublicOnboarding,
  markOnboardingAdminReady,
  markOnboardingItReady,
  releaseOnboardingAsset,
  savePublicOnboardingProfile,
  submitHodAdminRequirements,
  submitHodItRequirements,
  updateOnboardingJoiningDate,
  uploadPublicOnboardingDocument,
  type OnboardingCandidate,
  type PublicOnboardingProfilePayload,
} from "@/lib/onboarding";
import type { CreateStaffPayload, EmployeeDocumentKind, Role } from "@/lib/users";

export const onboardingKeys = {
  all: ["onboarding"] as const,
  list: (actorUserId: string, search?: string, status?: string) =>
    ["onboarding", "list", actorUserId, search ?? "", status ?? "ALL"] as const,
  detail: (id: string) => ["onboarding", "detail", id] as const,
  public: (token: string) => ["onboarding", "public", token] as const,
};

function syncOnboardingCache(
  queryClient: ReturnType<typeof useQueryClient>,
  row: OnboardingCandidate,
) {
  queryClient.setQueryData(onboardingKeys.detail(row.id), row);
  queryClient.setQueriesData<OnboardingCandidate[]>(
    { queryKey: ["onboarding", "list"] },
    (current) => {
      if (!current) return current;
      const exists = current.some((item) => item.id === row.id);
      return exists
        ? current.map((item) => (item.id === row.id ? { ...item, ...row } : item))
        : [row, ...current];
    },
  );
}

function removeOnboardingFromCache(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
) {
  queryClient.removeQueries({ queryKey: onboardingKeys.detail(id), exact: true });
  queryClient.setQueriesData<OnboardingCandidate[]>(
    { queryKey: ["onboarding", "list"] },
    (current) => (current ? current.filter((item) => item.id !== id) : current),
  );
}

export function useOnboardingList(
  actorUserId: string | null,
  actorRole: Role | null,
  filters?: { search?: string; status?: string },
) {
  return useQuery({
    queryKey: onboardingKeys.list(actorUserId ?? "", filters?.search, filters?.status),
    queryFn: () =>
      fetchOnboardingList({
        actorUserId: actorUserId!,
        actorRole: actorRole!,
        search: filters?.search,
        status: filters?.status,
      }),
    enabled: Boolean(actorUserId && actorRole),
  });
}

export function useOnboardingDetail(
  id: string | null,
  actorUserId: string | null,
  actorRole: Role | null,
) {
  return useQuery({
    queryKey: onboardingKeys.detail(id ?? ""),
    queryFn: () => fetchOnboardingDetail(id!, actorRole!, actorUserId!),
    enabled: Boolean(id && actorUserId && actorRole),
  });
}

export function useCreateOnboardingInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOnboardingInvite,
    onSuccess: (created: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, created);
      toast.success("Onboarding link created");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not create link");
    },
  });
}

export function useConfirmOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      employeeId,
      departmentId,
      designation,
      actorRole,
      actorUserId,
    }: {
      id: string;
      employeeId: string;
      departmentId?: string;
      designation?: string;
      actorRole: Role;
      actorUserId: string;
    }) =>
      confirmOnboarding(id, {
        employeeId,
        departmentId,
        designation,
        actorRole,
        actorUserId,
      }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      toast.success("Application confirmed and sent to department HOD");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not confirm");
    },
  });
}

export function useSubmitHodItRequirements() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      items,
      actorRole,
      actorUserId,
    }: {
      id: string;
      items: string[];
      actorRole: Role;
      actorUserId: string;
    }) => submitHodItRequirements(id, { items, actorRole, actorUserId }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      toast.success("Required IT assets & software submitted to Digital Infrastructure");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not submit required IT assets",
      );
    },
  });
}

export function useSubmitHodAdminRequirements() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      items,
      actorRole,
      actorUserId,
    }: {
      id: string;
      items: string[];
      actorRole: Role;
      actorUserId: string;
    }) => submitHodAdminRequirements(id, { items, actorRole, actorUserId }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      toast.success("Required Admin items submitted to Admin & Logistics");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not submit required Admin items",
      );
    },
  });
}

export function useCancelOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorRole,
      actorUserId,
    }: {
      id: string;
      actorRole: Role;
      actorUserId: string;
    }) => cancelOnboarding(id, actorRole, actorUserId),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("Invitation cancelled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not cancel");
    },
  });
}

export function useDeleteOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorRole,
      actorUserId,
    }: {
      id: string;
      actorRole: Role;
      actorUserId: string;
    }) => deleteOnboarding(id, actorRole, actorUserId),
    onSuccess: (_result, variables) => {
      removeOnboardingFromCache(queryClient, variables.id);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      toast.success("Onboarding record permanently deleted");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not delete record");
    },
  });
}

export function useUpdateOnboardingJoiningDate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      joiningDate,
      actorRole,
      actorUserId,
    }: {
      id: string;
      joiningDate: string;
      actorRole: Role;
      actorUserId: string;
    }) => updateOnboardingJoiningDate(id, joiningDate, actorRole, actorUserId),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      toast.success("Joining date updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update joining date");
    },
  });
}

export function useMarkOnboardingItReady() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      scotEmail,
      items,
      actorRole,
      actorUserId,
    }: {
      id: string;
      scotEmail: string;
      items: Array<{
        assetId?: string;
        name: string;
        serialNumber?: string;
        quantity: number;
      }>;
      actorRole: Role;
      actorUserId: string;
    }) =>
      markOnboardingItReady(id, {
        scotEmail,
        items,
        actorRole,
        actorUserId,
      }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("IT assets & SCOT email marked ready — Admin notified");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not complete IT preparation",
      );
    },
  });
}

export function useMarkOnboardingAdminReady() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      items,
      actorRole,
      actorUserId,
    }: {
      id: string;
      items: Array<{
        assetId?: string;
        name: string;
        serialNumber?: string;
        quantity: number;
      }>;
      actorRole: Role;
      actorUserId: string;
    }) =>
      markOnboardingAdminReady(id, {
        items,
        actorRole,
        actorUserId,
      }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("Admin assets marked ready — ready for joining date");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not complete Admin preparation",
      );
    },
  });
}

export function useEnrollOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CreateStaffPayload & { actorUserId: string };
    }) => enrollOnboarding(id, payload),
    onSuccess: (result) => {
      if (result?.candidate) {
        syncOnboardingCache(queryClient, result.candidate);
      }
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("Employee enrolled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not enroll");
    },
  });
}

export function useAssignOnboardingAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      assetId,
      notes,
      actorRole,
      actorUserId,
    }: {
      id: string;
      assetId: string;
      notes?: string;
      actorRole: Role;
      actorUserId: string;
    }) => assignOnboardingAsset(id, { assetId, notes, actorRole, actorUserId }),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("IT asset held for this joiner");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not hold asset");
    },
  });
}

export function useReleaseOnboardingAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      holdId,
      actorRole,
      actorUserId,
    }: {
      id: string;
      holdId: string;
      actorRole: Role;
      actorUserId: string;
    }) => releaseOnboardingAsset(id, holdId, actorRole, actorUserId),
    onSuccess: (row: OnboardingCandidate) => {
      syncOnboardingCache(queryClient, row);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success("Asset hold released");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not release asset");
    },
  });
}

export function usePublicOnboarding(token: string) {
  return useQuery({
    queryKey: onboardingKeys.public(token),
    queryFn: () => fetchPublicOnboarding(token),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useSavePublicOnboardingProfile(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PublicOnboardingProfilePayload) =>
      savePublicOnboardingProfile(token, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.public(token), data);
    },
  });
}

export function useUploadPublicOnboardingDocument(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      kind: EmployeeDocumentKind;
      fileName: string;
      fileUrl: string;
    }) => uploadPublicOnboardingDocument(token, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.public(token), data);
    },
  });
}

export function useDeletePublicOnboardingDocument(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => deletePublicOnboardingDocument(token, documentId),
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.public(token), data);
    },
  });
}

export function useCompletePublicOnboarding(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => completePublicOnboarding(token),
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.public(token), data);
      toast.success("Application submitted");
    },
  });
}
