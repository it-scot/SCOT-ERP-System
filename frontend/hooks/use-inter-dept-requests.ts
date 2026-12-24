import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  assignInterDeptRequest,
  cancelInterDeptRequest,
  createInterDeptRequest,
  deliverInterDeptRequest,
  fetchIncomingInterDeptRequests,
  fetchInterDeptHods,
  fetchInterDeptRequest,
  fetchMyInterDeptAssignments,
  fetchOutgoingInterDeptRequests,
  updateInterDeptAssignmentStatus,
  type CreateInterDeptRequestPayload,
  type InterDeptAssignmentStatus,
  type InterDeptRequest,
} from "@/lib/inter-dept-requests";
import type { TaskAttachment } from "@/lib/tasks";

export const INTER_DEPT_POLL_MS = 120_000;

export const interDeptKeys = {
  all: ["inter-dept-requests"] as const,
  hods: (actorUserId: string) => ["inter-dept-requests", "hods", actorUserId] as const,
  outgoing: (hodUserId: string, status?: string) =>
    ["inter-dept-requests", "outgoing", hodUserId, status ?? "all"] as const,
  incoming: (hodUserId: string, status?: string) =>
    ["inter-dept-requests", "incoming", hodUserId, status ?? "all"] as const,
  mine: (userId: string) => ["inter-dept-requests", "mine", userId] as const,
  detail: (id: string, actorUserId: string) =>
    ["inter-dept-requests", "detail", id, actorUserId] as const,
};

async function invalidateInterDept(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: interDeptKeys.all, refetchType: "all" });
  await queryClient.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "all" });
}

export function useInterDeptHods(actorUserId: string | null) {
  return useQuery({
    queryKey: interDeptKeys.hods(actorUserId ?? ""),
    queryFn: () => fetchInterDeptHods(actorUserId!),
    enabled: Boolean(actorUserId),
    staleTime: 30_000,
  });
}

export function useOutgoingInterDeptRequests(hodUserId: string | null, status?: string) {
  return useQuery({
    queryKey: interDeptKeys.outgoing(hodUserId ?? "", status),
    queryFn: () => fetchOutgoingInterDeptRequests(hodUserId!, status),
    enabled: Boolean(hodUserId),
    staleTime: 20_000,
    refetchInterval: INTER_DEPT_POLL_MS,
  });
}

export function useIncomingInterDeptRequests(hodUserId: string | null, status?: string) {
  return useQuery({
    queryKey: interDeptKeys.incoming(hodUserId ?? "", status),
    queryFn: () => fetchIncomingInterDeptRequests(hodUserId!, status),
    enabled: Boolean(hodUserId),
    staleTime: 20_000,
    refetchInterval: INTER_DEPT_POLL_MS,
  });
}

export function useMyInterDeptAssignments(userId: string | null) {
  return useQuery({
    queryKey: interDeptKeys.mine(userId ?? ""),
    queryFn: () => fetchMyInterDeptAssignments(userId!),
    enabled: Boolean(userId),
    staleTime: 20_000,
    refetchInterval: INTER_DEPT_POLL_MS,
  });
}

export function useInterDeptRequest(id: string | null, actorUserId: string | null) {
  return useQuery({
    queryKey: interDeptKeys.detail(id ?? "", actorUserId ?? ""),
    queryFn: () => fetchInterDeptRequest(id!, actorUserId!),
    enabled: Boolean(id && actorUserId),
    staleTime: 20_000,
    refetchInterval: INTER_DEPT_POLL_MS,
  });
}

export function useCreateInterDeptRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateInterDeptRequestPayload) => createInterDeptRequest(payload),
    onSuccess: async () => {
      await invalidateInterDept(queryClient);
      toast.success("Request sent");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not send request");
    },
  });
}

export function useAssignInterDeptRequest(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, assignedToIds }: { id: string; assignedToIds: string[] }) =>
      assignInterDeptRequest(id, actorUserId!, assignedToIds),
    onSuccess: async () => {
      await invalidateInterDept(queryClient);
      toast.success("Team assigned");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not assign team");
    },
  });
}

export function useUpdateInterDeptAssignmentStatus(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      assignmentId,
      status,
    }: {
      requestId: string;
      assignmentId: string;
      status: InterDeptAssignmentStatus;
    }) => updateInterDeptAssignmentStatus(requestId, assignmentId, actorUserId!, status),
    onSuccess: async (_data, variables) => {
      await invalidateInterDept(queryClient);
      toast.success(
        variables.status === "IN_PROGRESS" ? "Work started" : "Marked completed",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update assignment");
    },
  });
}

export function useDeliverInterDeptRequest(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      resultMessage,
      resultAttachments,
    }: {
      id: string;
      resultMessage: string;
      resultAttachments?: TaskAttachment[];
    }) => deliverInterDeptRequest(id, actorUserId!, resultMessage, resultAttachments),
    onSuccess: async () => {
      await invalidateInterDept(queryClient);
      toast.success("Result delivered");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not deliver result");
    },
  });
}

export function useCancelInterDeptRequest(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelInterDeptRequest(id, actorUserId!),
    onSuccess: async () => {
      await invalidateInterDept(queryClient);
      toast.success("Request cancelled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not cancel request");
    },
  });
}

export type { InterDeptRequest };
