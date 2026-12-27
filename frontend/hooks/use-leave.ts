import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { notificationKeys, useNotifications } from "@/hooks/use-notifications";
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
  type LeaveStatus,
  type LeaveType,
  type PendingLeavesResponse,
} from "@/lib/leave";
import { isLeaveNotification } from "@/lib/notifications";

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

function yearsForRequest(request: LeaveRequest) {
  const years = new Set<number>([new Date().getFullYear()]);
  const start = Date.parse(request.startDate);
  const end = Date.parse(request.endDate);
  if (!Number.isNaN(start)) years.add(new Date(start).getUTCFullYear());
  if (!Number.isNaN(end)) years.add(new Date(end).getUTCFullYear());
  return years;
}

function syncLeaveCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  request: LeaveRequest,
) {
  // Only patch detail queries that already have observers/queryFn.
  // Creating a detail entry with setQueryData (no queryFn) + invalidate(refetchType:"all")
  // throws "Missing queryFn" and surfaces as a toast after apply/reject.
  queryClient.setQueriesData<LeaveRequest>(
    {
      predicate: (query) =>
        query.queryKey[0] === "leave" && query.queryKey[1] === "detail" && query.queryKey[2] === request.id,
    },
    request,
  );

  const reqYears = yearsForRequest(request);
  for (const [key, current] of queryClient.getQueriesData<LeaveRequest[]>({ queryKey: ["leave", "mine"] })) {
    if (!Array.isArray(current) || key[2] !== request.userId) continue;
    const keyYear = key[3];
    if (typeof keyYear === "number" && !reqYears.has(keyYear)) continue;
    const exists = current.some((row) => row.id === request.id);
    queryClient.setQueryData(
      key,
      exists
        ? current.map((row) => (row.id === request.id ? { ...row, ...request } : row))
        : [request, ...current],
    );
  }

  patchPendingQueue(queryClient, "pending-hod", request);
  patchHrRegister(queryClient, request);
}

function patchPendingQueue(
  queryClient: ReturnType<typeof useQueryClient>,
  bucket: "pending-hod",
  request: LeaveRequest,
) {
  const keepPending =
    request.status === "PENDING_SUPERVISOR" || request.status === "PENDING_HOD";
  queryClient.setQueriesData<PendingLeavesResponse>({ queryKey: ["leave", bucket] }, (current) => {
    if (!current?.items) return current;
    if (!keepPending) {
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

/** HR register is read-only and includes all statuses — upsert the row in place. */
function patchHrRegister(
  queryClient: ReturnType<typeof useQueryClient>,
  request: LeaveRequest,
) {
  queryClient.setQueriesData<PendingLeavesResponse>({ queryKey: ["leave", "pending-hr"] }, (current) => {
    if (!current?.items) return current;
    const exists = current.items.some((row) => row.id === request.id);
    return {
      ...current,
      items: exists
        ? current.items.map((row) => (row.id === request.id ? { ...row, ...request } : row))
        : [request, ...current.items],
    };
  });
}

async function invalidateLeave(
  queryClient: ReturnType<typeof useQueryClient>,
  request?: LeaveRequest,
) {
  const tasks: Promise<unknown>[] = [
    queryClient.invalidateQueries({ queryKey: leaveKeys.all, refetchType: "all" }),
    queryClient.invalidateQueries({ queryKey: ["annual-leave-submissions"], refetchType: "all" }),
    queryClient.invalidateQueries({ queryKey: ["attendance"], refetchType: "all" }),
    queryClient.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "all" }),
  ];

  // Applicant balances may be inactive after a dashboard switcher hop (Employee → HOD/HR).
  // Force those keys to refetch so reserved remaining restores after reject/cancel.
  if (request) {
    for (const year of yearsForRequest(request)) {
      tasks.push(
        queryClient.invalidateQueries({
          queryKey: leaveKeys.myBalances(request.userId, year),
          refetchType: "all",
        }),
        queryClient.invalidateQueries({
          queryKey: leaveKeys.balances(request.userId, year),
          refetchType: "all",
        }),
        queryClient.invalidateQueries({
          queryKey: leaveKeys.overview(year),
          refetchType: "all",
        }),
      );
    }
  }

  // Use allSettled so a single failed refetch cannot skip balance refreshes
  // or turn a successful apply/reject into a "Missing queryFn" mutation error.
  await Promise.all(tasks.map((task) => task.catch(() => undefined)));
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
    staleTime: 0,
  });
}

function invalidateApplicantBalances(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
) {
  const year = new Date().getFullYear();
  void queryClient.invalidateQueries({
    queryKey: leaveKeys.myBalances(userId, year),
    refetchType: "all",
  });
  void queryClient.invalidateQueries({
    queryKey: leaveKeys.balances(userId, year),
    refetchType: "all",
  });
  void queryClient.invalidateQueries({
    queryKey: leaveKeys.overview(year),
    refetchType: "all",
  });
  void queryClient.invalidateQueries({
    queryKey: ["leave", "mine", userId],
    refetchType: "all",
  });
  void queryClient.invalidateQueries({
    queryKey: ["annual-leave-submissions"],
    refetchType: "all",
  });
  void queryClient.invalidateQueries({
    queryKey: ["attendance"],
    refetchType: "active",
  });
  void queryClient.invalidateQueries({
    queryKey: ["leave", "detail"],
    refetchType: "active",
  });
}

/**
 * When the existing notification poll delivers a new leave approve/reject alert,
 * refresh leave balances (and related leave queries) without a page reload.
 */
export function useSyncLeaveFromNotifications(userId: string | null) {
  const queryClient = useQueryClient();
  const { data } = useNotifications(userId);
  const seenRef = useRef<Set<string>>(new Set());
  const primedRef = useRef(false);

  useEffect(() => {
    seenRef.current = new Set();
    primedRef.current = false;
  }, [userId]);

  useEffect(() => {
    if (!userId || !data?.items) return;

    const leaveItems = data.items.filter(
      (item) => isLeaveNotification(item.type) || Boolean(item.leaveRequestId),
    );

    if (!primedRef.current) {
      for (const item of leaveItems) seenRef.current.add(item.id);
      primedRef.current = true;
      return;
    }

    let hasFresh = false;
    for (const item of leaveItems) {
      if (seenRef.current.has(item.id)) continue;
      seenRef.current.add(item.id);
      hasFresh = true;
    }
    if (!hasFresh) return;

    invalidateApplicantBalances(queryClient, userId);
  }, [data?.items, queryClient, userId]);
}

/**
 * When My Leaves polling observes approve / reject / cancel status changes,
 * refresh balance cards in sync with the table (covers cancel, which has no notification).
 */
export function useSyncLeaveBalancesOnStatusChange(
  userId: string | null,
  requests: LeaveRequest[] | undefined,
) {
  const queryClient = useQueryClient();
  const prevRef = useRef<Map<string, LeaveStatus>>(new Map());
  const primedRef = useRef(false);

  useEffect(() => {
    prevRef.current = new Map();
    primedRef.current = false;
  }, [userId]);

  useEffect(() => {
    if (!userId || !requests) return;

    if (!primedRef.current) {
      for (const row of requests) prevRef.current.set(row.id, row.status);
      primedRef.current = true;
      return;
    }

    let shouldRefresh = false;
    for (const row of requests) {
      const previous = prevRef.current.get(row.id);
      if (
        previous &&
        previous !== row.status &&
        (row.status === "APPROVED" || row.status === "REJECTED" || row.status === "CANCELLED")
      ) {
        shouldRefresh = true;
      }
      prevRef.current.set(row.id, row.status);
    }
    if (!shouldRefresh) return;

    invalidateApplicantBalances(queryClient, userId);
  }, [queryClient, requests, userId]);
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
    staleTime: 20_000,
    refetchInterval: 120_000,
  });
}

export function useLeaveRequest(id: string | null, userId: string | null) {
  return useQuery({
    queryKey: leaveKeys.detail(id ?? "", userId ?? ""),
    queryFn: () => fetchLeaveRequest(id!, userId!),
    enabled: Boolean(id && userId),
    staleTime: 20_000,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "PENDING_SUPERVISOR" ||
        status === "PENDING_HOD" ||
        status === "PENDING_HR"
        ? 120_000
        : false;
    },
  });
}

export function useApplyLeave(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ApplyLeavePayload) => applyLeave(payload),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient, request);
      toast.success("Leave request submitted");
      return request;
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not apply for leave");
    },
  });
}

export function useHodPendingLeaves(
  hodUserId: string | null,
  options?: { refetchInterval?: number | false; staleTime?: number },
) {
  return useQuery({
    queryKey: leaveKeys.pendingHod(hodUserId ?? ""),
    queryFn: () => fetchHodPendingLeaves(hodUserId!),
    enabled: Boolean(hodUserId),
    staleTime: options?.staleTime ?? 20_000,
    refetchInterval:
      options?.refetchInterval !== undefined ? options.refetchInterval : 120_000,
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
    staleTime: 20_000,
    refetchInterval: 120_000,
  });
}

export function useHodApproveLeave(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => hodApproveLeave(id, actorUserId!),
    onSuccess: async (request) => {
      syncLeaveCaches(queryClient, request);
      await invalidateLeave(queryClient, request);
      toast.success("Leave approved. Balance deducted.");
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
      await invalidateLeave(queryClient, request);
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
      await invalidateLeave(queryClient, request);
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
      await invalidateLeave(queryClient, request);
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
      await invalidateLeave(queryClient, request);
      toast.success("Leave request cancelled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not cancel leave");
    },
  });
}
