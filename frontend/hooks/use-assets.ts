import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addProcurementComment,
  addQuotation,
  addQuotationsBatch,
  assignAsset,
  confirmAssetDocument,
  createAsset,
  createAssetDocument,
  createAssetType,
  createProcurement,
  createRepair,
  deleteAsset,
  deleteAssetType,
  deleteQuotation,
  fetchAsset,
  fetchAssetHistory,
  fetchAssetMovements,
  fetchAssetTypes,
  fetchAssets,
  fetchAssignments,
  fetchNextAssetCode,
  fetchProcurement,
  fetchProcurementComments,
  fetchRepairs,
  issueScotSeal,
  returnAssignment,
  selectQuotation,
  updateAsset,
  updateAssetType,
  updateProcurementStatus,
  updateQuotation,
  updateRepair,
  type AddQuotationPayload,
  type AddQuotationsBatchPayload,
  type AssignAssetPayload,
  type AssetCondition,
  type AssetsFilters,
  type AssetCategory,
  type CreateAssetDocumentPayload,
  type CreateAssetPayload,
  type CreateAssetTypePayload,
  type CreateProcurementCommentPayload,
  type CreateProcurementPayload,
  type ProcurementComment,
  type CreateRepairPayload,
  type IssueScotSealPayload,
  type ProcurementStatus,
  type RepairStatus,
  type RepairType,
  type UpdateAssetPayload,
  type UpdateAssetTypePayload,
  type UpdateQuotationPayload,
  type UpdateRepairPayload,
} from "@/lib/assets";
import type { Role } from "@/lib/users";

export const PROCUREMENT_POLL_MS = 120_000;
export const PROCUREMENT_COMMENT_POLL_MS = 60_000;

export const assetKeys = {
  all: ["assets"] as const,
  list: (filters?: AssetsFilters) => ["assets", "list", filters ?? {}] as const,
  detail: (id: string) => ["assets", "detail", id] as const,
  types: (category: AssetCategory, includeInactive = false) =>
    ["assets", "types", category, includeInactive] as const,
  nextCode: (category: AssetCategory, type: string) =>
    ["assets", "next-code", category, type] as const,
  assignments: (filters?: {
    category?: AssetCategory;
    userId?: string;
    assetId?: string;
    activeOnly?: boolean;
  }) => ["assets", "assignments", filters ?? {}] as const,
  repairs: (filters?: { assetId?: string; status?: RepairStatus; repairType?: RepairType }) =>
    ["assets", "repairs", filters ?? {}] as const,
  movements: (filters?: { assetId?: string; userId?: string }) =>
    ["assets", "movements", filters ?? {}] as const,
  history: (id: string) => ["assets", "history", id] as const,
  procurement: (filters?: {
    status?: ProcurementStatus;
    category?: AssetCategory;
    requestedById?: string;
  }) => ["assets", "procurement", filters ?? {}] as const,
  comments: (requestId: string) => ["assets", "procurement", "comments", requestId] as const,
};

function invalidateAssets(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: assetKeys.all });
}

export function useAssets(filters?: AssetsFilters, options?: { enabled?: boolean }) {
  const isEmployeeProfileQuery = Boolean(filters?.userId);
  return useQuery({
    queryKey: assetKeys.list(filters),
    queryFn: () => fetchAssets(filters),
    enabled: options?.enabled ?? true,
    ...(isEmployeeProfileQuery
      ? { refetchOnMount: "always" as const, refetchOnWindowFocus: true }
      : {}),
  });
}

export function useAsset(id: string | null) {
  return useQuery({
    queryKey: assetKeys.detail(id ?? ""),
    queryFn: () => fetchAsset(id!),
    enabled: Boolean(id),
    refetchOnMount: "always",
  });
}

export function useAssetTypes(
  category: AssetCategory,
  options?: { enabled?: boolean; includeInactive?: boolean },
) {
  const includeInactive = Boolean(options?.includeInactive);
  return useQuery({
    queryKey: assetKeys.types(category, includeInactive),
    queryFn: () => fetchAssetTypes(category, { includeInactive }),
    enabled: options?.enabled ?? true,
  });
}

function invalidateAssetTypes(
  queryClient: ReturnType<typeof useQueryClient>,
  category: AssetCategory,
) {
  void queryClient.invalidateQueries({ queryKey: ["assets", "types", category] });
  void queryClient.invalidateQueries({ queryKey: ["assets", "next-code", category] });
}

export function useCreateAssetType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAssetTypePayload) => createAssetType(payload),
    onSuccess: (_row, variables) => {
      invalidateAssetTypes(queryClient, variables.category);
      toast.success("Asset type added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add type");
    },
  });
}

export function useUpdateAssetType(category: AssetCategory) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & UpdateAssetTypePayload) =>
      updateAssetType(id, payload),
    onSuccess: () => {
      invalidateAssetTypes(queryClient, category);
      invalidateAssets(queryClient);
      toast.success("Asset type updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update type");
    },
  });
}

export function useDeleteAssetType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      category: _category,
      ...payload
    }: {
      id: string;
      category: AssetCategory;
      actorUserId: string;
      actorRole: Role;
    }) => deleteAssetType(id, payload),
    onSuccess: (_data, variables) => {
      invalidateAssetTypes(queryClient, variables.category);
      toast.success("Asset type deleted");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not delete type");
    },
  });
}

export function useNextAssetCode(
  category: AssetCategory,
  type: string | null,
  options?: { enabled?: boolean },
) {
  const trimmed = type?.trim() ?? "";
  return useQuery({
    queryKey: assetKeys.nextCode(category, trimmed),
    queryFn: () => fetchNextAssetCode(category, trimmed),
    enabled: Boolean(trimmed) && trimmed.toLowerCase() !== "other" && (options?.enabled ?? true),
  });
}

export function useAssetAssignments(
  filters?: {
    category?: AssetCategory;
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

export function useAssetMovements(
  filters?: { assetId?: string; userId?: string },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: assetKeys.movements(filters),
    queryFn: () => fetchAssetMovements(filters),
    enabled: options?.enabled ?? true,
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
    category?: AssetCategory;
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

export function useProcurementComments(requestId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: assetKeys.comments(requestId ?? ""),
    queryFn: () => fetchProcurementComments(requestId!),
    enabled: Boolean(requestId) && (options?.enabled ?? true),
    refetchInterval: PROCUREMENT_COMMENT_POLL_MS,
    refetchOnWindowFocus: true,
  });
}

export function useAddProcurementComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      ...payload
    }: { requestId: string } & CreateProcurementCommentPayload) =>
      addProcurementComment(requestId, payload),
    onSuccess: (comment, variables) => {
      const requestId = comment.procurementRequestId || variables.requestId;
      const key = assetKeys.comments(requestId);
      queryClient.setQueryData(key, (current: ProcurementComment[] | undefined) => {
        const list = Array.isArray(current) ? current : [];
        if (list.some((item) => item.id === comment.id)) return list;
        return [comment, ...list];
      });
      void queryClient.invalidateQueries({ queryKey: key });
      // Refresh shared procurement payloads so the other role picks up notes on poll.
      void queryClient.invalidateQueries({ queryKey: ["assets", "procurement"] });
      toast.success("Comment added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add comment");
    },
  });
}

export function useCreateAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAssetPayload) => createAsset(payload),
    onSuccess: (asset) => {
      invalidateAssets(queryClient);
      invalidateAssetTypes(queryClient, asset.category);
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

export function useDeleteAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
      reason?: string;
    }) => deleteAsset(id, payload),
    onSuccess: (asset) => {
      queryClient.setQueryData(assetKeys.detail(asset.id), asset);
      invalidateAssets(queryClient);
      toast.success(`${asset.assetCode} retired`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not delete asset");
    },
  });
}

export function useAssignAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      payload: AssignAssetPayload & {
        assetId?: string;
        assetIds?: string[];
        conditionsByAssetId?: Record<string, AssetCondition>;
      },
    ) => {
      const { assetId, assetIds, conditionsByAssetId, ...body } = payload;
      const ids = assetIds?.length ? assetIds : assetId ? [assetId] : [];
      if (!ids.length) {
        throw new Error("Select at least one asset");
      }
      for (const id of ids) {
        await assignAsset(id, {
          ...body,
          condition: conditionsByAssetId?.[id] ?? body.condition,
        });
      }
      return ids.length;
    },
    onSuccess: (count) => {
      invalidateAssets(queryClient);
      toast.success(count === 1 ? "Asset assigned" : `${count} assets assigned`);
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
      condition?: AssetCondition;
      linkedTicketId?: string;
      notes?: string;
      stockLabel?: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      returnAssignment(payload.assignmentId, {
        condition: payload.condition,
        linkedTicketId: payload.linkedTicketId,
        notes: payload.notes,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (_data, variables) => {
      invalidateAssets(queryClient);
      toast.success(
        variables.stockLabel
          ? `Asset returned to ${variables.stockLabel}`
          : "Asset returned to stock",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not return asset");
    },
  });
}

export function useCreateAssetDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAssetDocumentPayload) => createAssetDocument(payload),
    onSuccess: (document) => {
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
      toast.success(`${document.documentNo} created`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not create document");
    },
  });
}

export function useConfirmAssetDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      id: string;
      actorUserId: string;
      actorRole: Role;
    }) =>
      confirmAssetDocument(payload.id, {
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (document) => {
      invalidateAssets(queryClient);
      toast.success(
        document.type === "HANDOVER"
          ? "Assets marked as issued"
          : document.type === "CLEARANCE"
            ? "Clearance confirmed — assets returned to stock"
            : "Return confirmed",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not confirm document");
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

export function useIssueScotSeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      assetId,
      ...payload
    }: { assetId: string } & IssueScotSealPayload) => issueScotSeal(assetId, payload),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("SCOT warranty seal issued");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not issue SCOT seal");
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
        status: "PENDING_COO",
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: () => {
      invalidateAssets(queryClient);
      toast.success("Verified — sent to COO for approval");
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
        PENDING_COO: "Verified — sent to COO for approval",
        APPROVED_BY_COO: "COO approved — Admin can purchase",
        PURCHASED: "Marked as purchased",
        HANDED_OVER: "Marked as handed over",
        REJECTED: "Quotation rejected — Admin can update and resend",
        QUOTATIONS_ADDED: "Returned to Admin for quotations",
      };
      toast.success(messages[variables.status] ?? "Procurement updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update request");
    },
  });
}
