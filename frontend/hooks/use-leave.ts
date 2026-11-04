import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  applyLeave,
  cancelLeaveRequest,
  fetchHodPendingLeaves,
  fetchHrPendingLeaves,
  fetchLeaveBalances,
  fetchLeaveOverview,
  fetchLeaveRequest,
  fetchMyLeaveBalances,
  fetchMyLeaveRequests,
  hodApproveLeave,
  hodRejectLeave,
  hrApproveLeave,
  hrRejectLeave,
  type ApplyLeavePayload,
  type LeaveRequest,
  type LeaveType,
  type PendingLeavesResponse,
} from "@/lib/leave";

export const leaveKeys = {
  all: ["leave"] as const,
  balances: (userId: string, year: number) => ["leave", "balances", userId, year] as const,
  myBalances: (userId: string, year: number) => ["leave", "mine-balances", userId, year] as const,
  overview: (year: number) => ["leave", "overview", year] as const,
  mine: (userId: string, year?: number) => ["leave", "mine", userId, year ?? "all"] as const,
  detail: (id: string, userId: string) => ["leave", "detail", id, userId] as const,
  pendingHod: (hodUserId: string) => ["leave", "pending-hod", hodUserId] as const,
  pendingHr: (actorUserId: string, departmentId?: string, type?: string) =>
    ["leave", "pending-hr", actorUserId, departmentId ?? "all", type ?? "all"] as const,
};

function syncLeaveCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  request: LeaveRequest,
) {
  queryClient.setQueryData(leaveKeys.detail(request.id, request.userId), request);
  queryClient.setQueriesData<LeaveRequest>(
    {
      predicate: (query) =>
        query.queryKey[0] === "leave" && query.queryKey[1] === "detail" && query.queryKey[2] === request.id,
    },
    request,
  );

  for (const [key, current] of queryClient.getQueriesData<LeaveRequest[]>({ queryKey: ["leave", "mine"] })) {
    if (!Array.isArray(current) || key[2] !== request.userId) continue;
    const exists = current.some((row) => row.id === request.id);
    queryClient.setQueryData(
      key,
      exists
        ? current.map((row) => (row.id === request.id ? { ...row, ...request } : row))
        : [request, ...current],
    );
  }

  patchPendingQueue(queryClient, "pending-hod", request, "PENDING_HOD");
  patchPendingQueue(queryClient, "pending-hr", request, "PENDING_HR");
}

function patchPendingQueue(
  queryClient: ReturnType<typeof useQueryClient>,
  bucket: "pending-hod" | "pending-hr",
  request: LeaveRequest,
  keepStatus: LeaveRequest["status"],
) {
  queryClient.setQueriesData<PendingLeavesResponse>({ queryKey: ["leave", bucket] }, (current) => {
    if (!current?.items) return current;
    if (request.status !== keepStatus) {
      return { ...current, items: current.items.filter((row) => row.id !== request.id) };
    }
    const exists = current.items.some((row) => row.id === request.id);
    return {
      ...current,
      items: exists
        ? current.items.map((row) => (row.id === request.id ? { ...row, ...request } : row))
        : [...current.items, request],
    };
  });
}

async function invalidateLeave(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: leaveKeys.all, refetchType: "all" });
  await queryClient.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "all" });
}

export function useLeaveBalances(userId: string | null, year: number) {
  return useQuery({
    queryKey: leaveKeys.balances(userId ?? "", year),
    queryFn: () => fetchLeaveBalances(userId!, year),
    enabled: Boolean(userId),
  });
}

export function useMyLeaveBalances(userId: string | null, year: number) {
  return useQuery({
    queryKey: leaveKeys.myBalances(userId ?? "", year),
    queryFn: () => fetchMyLeaveBalances(userId!, year),
    enabled: Boolean(userId),
  });
}

export function useLeaveOverview(year: number, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.overview(year),
    queryFn: () => fetchLeaveOverview(year),
    enabled,
  });
}

export function useMyLeaveRequests(userId: string | null, year?: number) {
  return useQuery({
    queryKey: leaveKeys.mine(userId ?? "", year),
    queryFn: () => fetchMyLeaveRequests(userId!, year),
    enabled: Boolean(userId),
    staleTime: 0,
    refetchInterval: 8_000,
  });
}

export function useLeaveRequest(id: string | null, userId: string | null) {
  return useQuery({
    queryKey: leaveKeys.detail(id ?? "", userId ?? ""),
    queryFn: () => fetchLeaveRequest(id!, userId!),
    enabled: Boolean(id && userId),
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "PENDING_HOD" || status === "PENDING_HR" ? 4_000 : false;
    },
  });
}

export function useApplyLeave(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ApplyLeavePayload) => applyLeave(payload),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave request submitted");
      return request;
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not apply for leave");
    },
  });
}

export function useHodPendingLeaves(hodUserId: string | null) {
  return useQuery({
    queryKey: leaveKeys.pendingHod(hodUserId ?? ""),
    queryFn: () => fetchHodPendingLeaves(hodUserId!),
    enabled: Boolean(hodUserId),
    staleTime: 0,
    refetchInterval: 10_000,
  });
}

export function useHrPendingLeaves(
  actorUserId: string | null,
  filters?: { departmentId?: string; type?: LeaveType },
) {
  return useQuery({
    queryKey: leaveKeys.pendingHr(actorUserId ?? "", filters?.departmentId, filters?.type),
    queryFn: () => fetchHrPendingLeaves(actorUserId!, filters),
    enabled: Boolean(actorUserId),
    staleTime: 0,
    refetchInterval: 10_000,
  });
}

export function useHodApproveLeave(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => hodApproveLeave(id, actorUserId!),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave sent to HR");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not approve leave");
    },
  });
}

export function useHodRejectLeave(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      hodRejectLeave(id, actorUserId!, reason),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave declined");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not decline leave");
    },
  });
}

export function useHrApproveLeave(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => hrApproveLeave(id, actorUserId!),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave approved. Balance deducted.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not approve leave");
    },
  });
}

export function useHrRejectLeave(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      hrRejectLeave(id, actorUserId!, reason),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave declined");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not decline leave");
    },
  });
}

export function useCancelLeave(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => cancelLeaveRequest(id, userId!),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient);
      toast.success("Leave request cancelled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not cancel leave");
    },
  });
}
