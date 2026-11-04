import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addQuotation,
  addQuotationsBatch,
  assignAsset,
  createAsset,
  createProcurement,
  createRepair,
  deleteQuotation,
  fetchAsset,
  fetchAssetHistory,
  fetchAssetMovements,
  fetchAssets,
  fetchAssignments,
  fetchProcurement,
  fetchRepairs,
  returnAssignment,
  selectQuotation,
  updateAsset,
  updateProcurementStatus,
  updateQuotation,
  updateRepair,
  type AddQuotationPayload,
  type AddQuotationsBatchPayload,
  type AssignAssetPayload,
  type AssetsFilters,
  type CreateAssetPayload,
  type CreateProcurementPayload,
  type CreateRepairPayload,
  type ProcurementStatus,
  type RepairStatus,
  type RepairType,
  type UpdateAssetPayload,
  type UpdateQuotationPayload,
  type UpdateRepairPayload,
} from "@/lib/assets";
import type { Role } from "@/lib/users";

export const PROCUREMENT_POLL_MS = 12_000;

export const assetKeys = {
  all: ["assets"] as const,
  list: (filters?: AssetsFilters) => ["assets", "list", filters ?? {}] as const,
  detail: (id: string) => ["assets", "detail", id] as const,
  assignments: (filters?: { userId?: string; assetId?: string; activeOnly?: boolean }) =>
    ["assets", "assignments", filters ?? {}] as const,
  repairs: (filters?: { assetId?: string; status?: RepairStatus; repairType?: RepairType }) =>
    ["assets", "repairs", filters ?? {}] as const,
  movements: (filters?: { assetId?: string; userId?: string }) =>
    ["assets", "movements", filters ?? {}] as const,
  history: (id: string) => ["assets", "history", id] as const,
  procurement: (filters?: { status?: ProcurementStatus; requestedById?: string }) =>
    ["assets", "procurement", filters ?? {}] as const,
};

function invalidateAssets(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: assetKeys.all });
}

export function useAssets(filters?: AssetsFilters, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: assetKeys.list(filters),
    queryFn: () => fetchAssets(filters),
    enabled: options?.enabled ?? true,
  });
}

export function useAsset(id: string | null) {
  return useQuery({
    queryKey: assetKeys.detail(id ?? ""),
    queryFn: () => fetchAsset(id!),
    enabled: Boolean(id),
  });
}

export function useAssetAssignments(
  filters?: {
    userId?: string;
    assetId?: string;
    activeOnly?: boolean;
  },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: assetKeys.assignments(filters),
    queryFn: () => fetchAssignments(filters),
    enabled: options?.enabled ?? true,
  });
}

export function useAssetRepairs(
  filters?: {
    assetId?: string;
    status?: RepairStatus;
    repairType?: RepairType;
  },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: assetKeys.repairs(filters),
    queryFn: () => fetchRepairs(filters),
    enabled: options?.enabled ?? true,
  });
}

export function useAssetMovements(filters?: { assetId?: string; userId?: string }) {
  return useQuery({
    queryKey: assetKeys.movements(filters),
    queryFn: () => fetchAssetMovements(filters),
  });
}

export function useAssetHistory(assetId: string | null) {
  return useQuery({
    queryKey: assetKeys.history(assetId ?? ""),
    queryFn: () => fetchAssetHistory(assetId!),
    enabled: Boolean(assetId),
  });
}

export function useProcurement(
  filters?: {
    status?: ProcurementStatus;
    requestedById?: string;
  },
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  return useQuery({
    queryKey: assetKeys.procurement(filters),
    queryFn: () => fetchProcurement(filters),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchInterval ?? PROCUREMENT_POLL_MS,
  });
}

export function useCreateAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAssetPayload) => createAsset(payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Asset added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add asset");
    },
  });
}

export function useUpdateAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & UpdateAssetPayload) =>
      updateAsset(id, payload),
    onSuccess: (asset) => {
      queryClient.setQueryData(assetKeys.detail(asset.id), asset);
      invalidateAssets(queryClient);
      toast.success("Asset updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update asset");
    },
  });
}

export function useAssignAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ assetId, ...payload }: { assetId: string } & AssignAssetPayload) =>
      assignAsset(assetId, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Asset assigned");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not assign asset");
    },
  });
}

export function useReturnAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      assignmentId: string;
      notes?: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      returnAssignment(payload.assignmentId, {
        notes: payload.notes,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Asset returned");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not return asset");
    },
  });
}

export function useCreateRepair() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ assetId, ...payload }: { assetId: string } & CreateRepairPayload) =>
      createRepair(assetId, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Repair recorded");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not record repair");
    },
  });
}

export function useUpdateRepair() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & UpdateRepairPayload) =>
      updateRepair(id, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Repair updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update repair");
    },
  });
}

export function useCreateProcurement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateProcurementPayload) => createProcurement(payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Procurement request created");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not create request");
    },
  });
}

export function useSelectQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      requestId: string;
      quotationId: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      selectQuotation(payload.requestId, payload.quotationId, {
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Quotation selected");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not select quotation");
    },
  });
}

export function useVerifyProcurement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      requestId: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      updateProcurementStatus(payload.requestId, {
        status: "VERIFIED_BY_DI",
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Quotation verified");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not verify request");
    },
  });
}

export function useAddQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, ...payload }: { requestId: string } & AddQuotationPayload) =>
      addQuotation(requestId, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Quotation added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add quotation");
    },
  });
}

export function useAddQuotationsBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      ...payload
    }: { requestId: string } & AddQuotationsBatchPayload) =>
      addQuotationsBatch(requestId, payload),
    onSuccess: (_, variables) => {
      invalidateAssets(queryClient);
      const count = variables.quotations.length;
      toast.success(count === 1 ? "Quotation saved" : `${count} quotations saved`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save quotations");
    },
  });
}

export function useUpdateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      quotationId,
      ...payload
    }: { requestId: string; quotationId: string } & UpdateQuotationPayload) =>
      updateQuotation(requestId, quotationId, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Quotation updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update quotation");
    },
  });
}

export function useDeleteQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      requestId: string;
      quotationId: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      deleteQuotation(payload.requestId, payload.quotationId, {
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Quotation removed");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not remove quotation");
    },
  });
}

export function useUpdateProcurement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      requestId: string;
      status: ProcurementStatus;
      actorUserId: string;
      actorRole: Role;
      rejectionReason?: string;
    }) =>
      updateProcurementStatus(payload.requestId, {
        status: payload.status,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
        rejectionReason: payload.rejectionReason,
      }),
    onSuccess: (_, variables) => {
      invalidateAssets(queryClient);
      const messages: Partial<Record<ProcurementStatus, string>> = {
        SENT_TO_DI: "Sent to DI for verification",
        PURCHASED: "Marked as purchased",
        HANDED_OVER: "Marked as handed over",
        REJECTED: "Quotation rejected — Admin can update and resend",
        QUOTATIONS_ADDED: "Quotations updated",
      };
      toast.success(messages[variables.status] ?? "Procurement updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update request");
    },
  });
}
