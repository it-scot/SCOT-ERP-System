import { apiGet, apiPatch, apiPost } from "@/lib/api";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "REVIEWED";

export type TaskPerson = {
  id: string;
  fullName: string;
  firstName: string;
  employeeId: string | null;
  email: string;
  role: string;
  departmentId: string | null;
  department: { id: string; name: string; code: string | null } | null;
};

export type TaskAttachment = {
  url: string;
  fileName: string;
};

export type TeamTask = {
  id: string;
  title: string;
  description: string | null;
  assignedToId: string;
  assignedById: string;
  departmentId: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  attachments: TaskAttachment[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  overdue: boolean;
  assignedTo: TaskPerson;
  assignedBy: TaskPerson;
  department: { id: string; name: string; code: string | null };
};

export type TaskSummary = {
  year: number;
  month: number;
  departmentId: string;
  departmentName: string | null;
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
};

export type TaskFilters = {
  status?: TaskStatus;
  assignedToId?: string;
  year?: number;
  month?: number;
};

export type CreateTaskPayload = {
  title: string;
  description?: string;
  assignedToId: string;
  assignedById: string;
  dueDate: string;
  priority?: TaskPriority;
  attachments?: TaskAttachment[];
};

export const TASK_STATUSES: TaskStatus[] = ["PENDING", "IN_PROGRESS", "COMPLETED", "REVIEWED"];
export const TASK_PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "HIGH"];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  REVIEWED: "Reviewed",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export const TASK_NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  PENDING: "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

export const TASK_NEXT_LABEL: Partial<Record<TaskStatus, string>> = {
  PENDING: "Start task",
  IN_PROGRESS: "Mark completed",
};

export function formatTaskDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatTaskDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function monthLabel(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function taskHref(taskId?: string | null) {
  if (!taskId) return "/tasks";
  return `/tasks?id=${taskId}`;
}

function taskParams(filters?: TaskFilters) {
  return {
    status: filters?.status,
    assignedToId: filters?.assignedToId,
    year: filters?.year ? String(filters.year) : undefined,
    month: filters?.month ? String(filters.month) : undefined,
  };
}

export function fetchMyTasks(userId: string, filters?: TaskFilters) {
  return apiGet<TeamTask[]>("/tasks/my", {
    userId,
    ...taskParams(filters),
  });
}

export function fetchTeamTasks(hodUserId: string, filters?: TaskFilters) {
  return apiGet<TeamTask[]>("/tasks/team", {
    hodUserId,
    ...taskParams(filters),
  });
}

export function fetchTaskSummary(hodUserId: string, year?: number, month?: number) {
  return apiGet<TaskSummary>("/tasks/summary", {
    hodUserId,
    year: year ? String(year) : undefined,
    month: month ? String(month) : undefined,
  });
}

export function fetchTask(id: string, actorUserId: string) {
  return apiGet<TeamTask>(`/tasks/${id}`, { actorUserId });
}

export function createTask(payload: CreateTaskPayload) {
  return apiPost<TeamTask>("/tasks", payload);
}

export function updateTaskStatus(id: string, status: TaskStatus, actorUserId: string) {
  return apiPatch<TeamTask>(`/tasks/${id}/status`, { status, actorUserId });
}

export function reviewTask(id: string, actorUserId: string) {
  return apiPatch<TeamTask>(`/tasks/${id}/review`, { actorUserId });
}
