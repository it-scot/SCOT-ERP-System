import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  addTaskAttachments,
  addTaskComment,
  cancelTask,
  createTask,
  fetchMyTasks,
  fetchTask,
  fetchTaskSummary,
  fetchTeamTasks,
  reassignTask,
  reviewTask,
  updateTask,
  updateTaskStatus,
  type CreateTaskPayload,
  type TaskAttachment,
  type TaskFilters,
  type TaskStatus,
  type TeamTask,
  type UpdateTaskPayload,
} from "@/lib/tasks";

export const TASK_POLL_MS = 120_000;

export const taskKeys = {
  all: ["tasks"] as const,
  mine: (userId: string, filters?: TaskFilters) =>
    ["tasks", "mine", userId, filters ?? {}] as const,
  team: (hodUserId: string, filters?: TaskFilters) =>
    ["tasks", "team", hodUserId, filters ?? {}] as const,
  summary: (hodUserId: string, year?: number, month?: number) =>
    ["tasks", "summary", hodUserId, year ?? "current", month ?? "current"] as const,
  detail: (id: string, actorUserId: string) => ["tasks", "detail", id, actorUserId] as const,
};

function syncTaskCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  task: TeamTask,
) {
  queryClient.setQueriesData<TeamTask>(
    {
      predicate: (query) =>
        query.queryKey[0] === "tasks" &&
        query.queryKey[1] === "detail" &&
        query.queryKey[2] === task.id,
    },
    task,
  );

  for (const bucket of ["mine", "team"] as const) {
    queryClient.setQueriesData<TeamTask[]>({ queryKey: ["tasks", bucket] }, (current) => {
      if (!Array.isArray(current)) return current;
      const exists = current.some((row) => row.id === task.id);
      return exists
        ? current.map((row) => (row.id === task.id ? { ...row, ...task } : row))
        : [task, ...current];
    });
  }
}

async function invalidateTasks(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: taskKeys.all, refetchType: "all" });
  await queryClient.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "all" });
}

export function useMyTasks(userId: string | null, filters?: TaskFilters) {
  return useQuery({
    queryKey: taskKeys.mine(userId ?? "", filters),
    queryFn: () => fetchMyTasks(userId!, filters),
    enabled: Boolean(userId),
    staleTime: 20_000,
    refetchInterval: TASK_POLL_MS,
  });
}

export function useTeamTasks(hodUserId: string | null, filters?: TaskFilters) {
  return useQuery({
    queryKey: taskKeys.team(hodUserId ?? "", filters),
    queryFn: () => fetchTeamTasks(hodUserId!, filters),
    enabled: Boolean(hodUserId),
    staleTime: 20_000,
    refetchInterval: TASK_POLL_MS,
  });
}

export function useTaskSummary(hodUserId: string | null, year?: number, month?: number) {
  return useQuery({
    queryKey: taskKeys.summary(hodUserId ?? "", year, month),
    queryFn: () => fetchTaskSummary(hodUserId!, year, month),
    enabled: Boolean(hodUserId),
    staleTime: 20_000,
    refetchInterval: TASK_POLL_MS,
  });
}

export function useTask(id: string | null, actorUserId: string | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? "", actorUserId ?? ""),
    queryFn: () => fetchTask(id!, actorUserId!),
    enabled: Boolean(id && actorUserId),
    staleTime: 20_000,
    refetchInterval: TASK_POLL_MS,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTaskPayload) => createTask(payload),
    onSuccess: async (tasks) => {
      for (const task of tasks) syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success(
        tasks.length === 1
          ? "Task assigned"
          : `${tasks.length} tasks assigned`,
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not assign task");
    },
  });
}

export function useUpdateTask(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTaskPayload }) =>
      updateTask(id, actorUserId!, payload),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success("Task updated");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update task");
    },
  });
}

export function useUpdateTaskStatus(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      updateTaskStatus(id, status, actorUserId!),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success(
        task.status === "IN_PROGRESS" ? "Task started" : "Task marked completed",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update task");
    },
  });
}

export function useReviewTask(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => reviewTask(id, actorUserId!),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success("Task reviewed");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not review task");
    },
  });
}

export function useCancelTask(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => cancelTask(id, actorUserId!),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success("Task cancelled");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not cancel task");
    },
  });
}

export function useReassignTask(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, assignedToIds }: { id: string; assignedToIds: string[] }) =>
      reassignTask(id, actorUserId!, assignedToIds),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      const count = task.groupAssignees?.length ?? 1;
      toast.success(count > 1 ? `Reassigned to ${count} employees` : "Task reassigned");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not reassign task");
    },
  });
}

export function useAddTaskComment(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      addTaskComment(id, actorUserId!, body),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success("Comment added");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not add comment");
    },
  });
}

export function useAddTaskAttachments(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, attachments }: { id: string; attachments: TaskAttachment[] }) =>
      addTaskAttachments(id, actorUserId!, attachments),
    onSuccess: async (task) => {
      syncTaskCaches(queryClient, task);
      await invalidateTasks(queryClient);
      toast.success("Attachment uploaded");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not upload attachment");
    },
  });
}
