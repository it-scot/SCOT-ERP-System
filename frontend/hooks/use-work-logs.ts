import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Role } from "@/lib/users";
import {
  createWorkLog,
  deleteWorkLog,
  fetchWorkLogs,
  updateWorkLog,
  type WorkLogPayload,
  type WorkLogType,
} from "@/lib/work-logs";

export const workLogKeys = {
  all: ["work-logs"] as const,
  list: (filters: {
    actorUserId: string;
    from?: string;
    to?: string;
    workType?: WorkLogType;
  }) => ["work-logs", "list", filters] as const,
};

export function useWorkLogs(filters: {
  actorUserId: string | null;
  actorRole: Role | null;
  from?: string;
  to?: string;
  workType?: WorkLogType;
}) {
  return useQuery({
    queryKey: workLogKeys.list({
      actorUserId: filters.actorUserId ?? "",
      from: filters.from,
      to: filters.to,
      workType: filters.workType,
    }),
    queryFn: () =>
      fetchWorkLogs({
        actorUserId: filters.actorUserId!,
        actorRole: filters.actorRole!,
        from: filters.from,
        to: filters.to,
        workType: filters.workType,
      }),
    enabled: Boolean(filters.actorUserId && filters.actorRole === "DI"),
  });
}

export function useCreateWorkLog(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: WorkLogPayload) => createWorkLog(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workLogKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["di-reports"] });
      toast.success("Work log saved");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save work log");
    },
  });
}

export function useUpdateWorkLog(actorUserId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string } & WorkLogPayload) =>
      updateWorkLog(payload.id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workLogKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["di-reports"] });
      toast.success("Work log updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update work log");
    },
  });
}

export function useDeleteWorkLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; actorUserId: string; actorRole: Role }) =>
      deleteWorkLog(payload.id, payload.actorUserId, payload.actorRole),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workLogKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["di-reports"] });
      toast.success("Work log deleted");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not delete work log");
    },
  });
}
