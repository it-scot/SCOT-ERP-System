import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatStaffCardName } from "@/lib/users";
import {
  assertTicketAttachmentFile,
  readFileAsDataUrl,
  TICKET_ATTACHMENT_ACCEPT,
} from "@/lib/files";

export const TASK_ATTACHMENT_ACCEPT = TICKET_ATTACHMENT_ACCEPT;
export const TASK_ATTACHMENT_MAX_MB = 5;

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";
export type TaskStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REVIEWED"
  | "CANCELLED";

export type TaskPerson = {
  id: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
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

export type TaskComment = {
  id: string;
  body: string;
  createdAt: string;
  authorId: string;
  author: {
    id: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    employeeId: string | null;
    role: string;
  };
};

export type TaskGroupAssignee = {
  taskId: string;
  status: TaskStatus;
  overdue: boolean;
  assignedTo: TaskPerson;
};

export type TeamTask = {
  id: string;
  groupId: string;
  title: string;
  description: string | null;
  assignedToId: string;
  assignedById: string;
  departmentId: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  attachments: TaskAttachment[];
  comments: TaskComment[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  overdue: boolean;
  assignedTo: TaskPerson;
  assignedBy: TaskPerson;
  department: { id: string; name: string; code: string | null };
  groupAssignees: TaskGroupAssignee[];
};

export type TaskGroup = {
  key: string;
  groupId: string;
  title: string;
  dueDate: string;
  priority: TaskPriority;
  createdAt: string;
  overdue: boolean;
  status: TaskStatus | "MIXED";
  tasks: TeamTask[];
  assignees: TaskGroupAssignee[];
  representative: TeamTask;
};

export type TaskEmployeeSummary = {
  userId: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  employeeId: string | null;
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  cancelled: number;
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
  cancelled: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
  byEmployee: TaskEmployeeSummary[];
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
  assignedToIds: string[];
  assignedById: string;
  dueDate: string;
  priority?: TaskPriority;
  attachments?: TaskAttachment[];
};

export type UpdateTaskPayload = {
  title?: string;
  description?: string | null;
  dueDate?: string;
  priority?: TaskPriority;
};

export const TASK_STATUSES: TaskStatus[] = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "REVIEWED",
  "CANCELLED",
];
export const TASK_PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "HIGH"];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  REVIEWED: "Reviewed",
  CANCELLED: "Cancelled",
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

export function canEditTask(status: TaskStatus) {
  return status === "PENDING" || status === "IN_PROGRESS";
}

export function canCancelTask(status: TaskStatus) {
  return status !== "REVIEWED" && status !== "CANCELLED";
}

export function canReassignTask(status: TaskStatus) {
  return status === "PENDING" || status === "IN_PROGRESS";
}

export function canAddTaskAttachments(status: TaskStatus) {
  return status !== "REVIEWED" && status !== "CANCELLED";
}

export function taskGroupKey(task: TeamTask) {
  if (task.groupId) return task.groupId;
  const created = new Date(task.createdAt);
  const bucket = Number.isNaN(created.getTime())
    ? task.createdAt
    : created.toISOString().slice(0, 16);
  return `${task.title}|${task.dueDate.slice(0, 10)}|${bucket}`;
}

export function resolveGroupAssignees(task: TeamTask): TaskGroupAssignee[] {
  if (task.groupAssignees?.length) return task.groupAssignees;
  return [
    {
      taskId: task.id,
      status: task.status,
      overdue: task.overdue,
      assignedTo: task.assignedTo,
    },
  ];
}

export function groupTeamTasks(tasks: TeamTask[]): TaskGroup[] {
  const map = new Map<string, TeamTask[]>();
  for (const task of tasks) {
    const key = taskGroupKey(task);
    const bucket = map.get(key);
    if (bucket) bucket.push(task);
    else map.set(key, [task]);
  }

  return [...map.entries()].map(([key, members]) => {
    const sorted = [...members].sort((a, b) =>
      formatStaffCardName(a.assignedTo).localeCompare(formatStaffCardName(b.assignedTo)),
    );
    const representative = sorted[0]!;
    const assignees = sorted.map((task) => ({
      taskId: task.id,
      status: task.status,
      overdue: task.overdue,
      assignedTo: task.assignedTo,
    }));
    const statuses = new Set(assignees.map((row) => row.status));
    return {
      key,
      groupId: representative.groupId || key,
      title: representative.title,
      dueDate: representative.dueDate,
      priority: representative.priority,
      createdAt: representative.createdAt,
      overdue: assignees.some((row) => row.overdue),
      status: statuses.size === 1 ? assignees[0]!.status : ("MIXED" as const),
      tasks: sorted,
      assignees,
      representative,
    };
  });
}

export function formatAssigneeCount(count: number) {
  return count === 1 ? "1 employee" : `${count} employees`;
}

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

/** Calendar-day relative label for due dates (e.g. "in 5 days", "today", "2 days ago"). */
export function formatTaskDueRelative(value: string) {
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return "";
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((dueUtc - todayUtc) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  return rtf.format(days, "day");
}

export function formatTaskDueLabel(value: string) {
  const absolute = formatTaskDate(value);
  const relative = formatTaskDueRelative(value);
  return relative ? `${absolute} · ${relative}` : absolute;
}

export type MyTasksLayout = "cards" | "table";
export type MyTasksSort = "dueAsc" | "dueDesc" | "priority";
export type TeamTasksSort =
  | "dueAsc"
  | "dueDesc"
  | "priorityHigh"
  | "priorityLow"
  | "status"
  | "assignee";

export const MY_TASKS_LAYOUT_KEY = "scot-my-tasks-layout";
export const MY_TASKS_SORT_KEY = "scot-my-tasks-sort";
export const TEAM_TASKS_SORT_KEY = "scot-team-tasks-sort";

export const MY_TASKS_SORT_OPTIONS: Array<{ value: MyTasksSort; label: string }> = [
  { value: "dueAsc", label: "Due date ↑" },
  { value: "dueDesc", label: "Due date ↓" },
  { value: "priority", label: "Priority" },
];

export const TEAM_TASKS_SORT_OPTIONS: Array<{ value: TeamTasksSort; label: string }> = [
  { value: "dueAsc", label: "Due date ↑" },
  { value: "dueDesc", label: "Due date ↓" },
  { value: "priorityHigh", label: "Priority · High → Low" },
  { value: "priorityLow", label: "Priority · Low → High" },
  { value: "status", label: "Status" },
  { value: "assignee", label: "Assignee" },
];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

const STATUS_RANK: Record<TaskStatus, number> = {
  PENDING: 0,
  IN_PROGRESS: 1,
  COMPLETED: 2,
  REVIEWED: 3,
  CANCELLED: 4,
};

export function sortMyTasks(tasks: TeamTask[], sort: MyTasksSort) {
  const copy = [...tasks];
  copy.sort((a, b) => {
    if (sort === "priority") {
      const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (byPriority !== 0) return byPriority;
      return String(a.dueDate).localeCompare(String(b.dueDate));
    }
    const byDue = String(a.dueDate).localeCompare(String(b.dueDate));
    return sort === "dueAsc" ? byDue : -byDue;
  });
  return copy;
}

function compareByTeamSort(
  sort: TeamTasksSort,
  a: {
    dueDate: string;
    priority: TaskPriority;
    status: TaskStatus | "MIXED";
    title: string;
    assigneeName: string;
  },
  b: {
    dueDate: string;
    priority: TaskPriority;
    status: TaskStatus | "MIXED";
    title: string;
    assigneeName: string;
  },
) {
  if (sort === "priorityHigh" || sort === "priorityLow") {
    const dir = sort === "priorityHigh" ? 1 : -1;
    const byPriority = (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * dir;
    if (byPriority !== 0) return byPriority;
    return String(a.dueDate).localeCompare(String(b.dueDate));
  }
  if (sort === "status") {
    const rank = (status: TaskStatus | "MIXED") =>
      status === "MIXED" ? 99 : STATUS_RANK[status];
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) return byStatus;
    return String(a.dueDate).localeCompare(String(b.dueDate));
  }
  if (sort === "assignee") {
    const byAssignee = a.assigneeName.localeCompare(b.assigneeName);
    if (byAssignee !== 0) return byAssignee;
    return a.title.localeCompare(b.title);
  }
  const byDue = String(a.dueDate).localeCompare(String(b.dueDate));
  return sort === "dueAsc" ? byDue : -byDue;
}

export function sortTeamTasks(tasks: TeamTask[], sort: TeamTasksSort) {
  const copy = [...tasks];
  copy.sort((a, b) =>
    compareByTeamSort(
      sort,
      {
        dueDate: a.dueDate,
        priority: a.priority,
        status: a.status,
        title: a.title,
        assigneeName: formatStaffCardName(a.assignedTo),
      },
      {
        dueDate: b.dueDate,
        priority: b.priority,
        status: b.status,
        title: b.title,
        assigneeName: formatStaffCardName(b.assignedTo),
      },
    ),
  );
  return copy;
}

export function sortTeamTaskGroups(groups: TaskGroup[], sort: TeamTasksSort) {
  const copy = [...groups];
  copy.sort((a, b) =>
    compareByTeamSort(
      sort,
      {
        dueDate: a.dueDate,
        priority: a.priority,
        status: a.status,
        title: a.title,
        assigneeName: a.assignees[0]
          ? formatStaffCardName(a.assignees[0].assignedTo)
          : a.title,
      },
      {
        dueDate: b.dueDate,
        priority: b.priority,
        status: b.status,
        title: b.title,
        assigneeName: b.assignees[0]
          ? formatStaffCardName(b.assignees[0].assignedTo)
          : b.title,
      },
    ),
  );
  return copy;
}

export function readTeamTasksSort(): TeamTasksSort {
  if (typeof window === "undefined") return "dueAsc";
  try {
    const raw = window.localStorage.getItem(TEAM_TASKS_SORT_KEY);
    if (
      raw === "dueAsc" ||
      raw === "dueDesc" ||
      raw === "priorityHigh" ||
      raw === "priorityLow" ||
      raw === "status" ||
      raw === "assignee"
    ) {
      return raw;
    }
    return "dueAsc";
  } catch {
    return "dueAsc";
  }
}

export function writeTeamTasksSort(sort: TeamTasksSort) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TEAM_TASKS_SORT_KEY, sort);
}

export function readMyTasksLayout(): MyTasksLayout {
  if (typeof window === "undefined") return "cards";
  try {
    const raw = window.localStorage.getItem(MY_TASKS_LAYOUT_KEY);
    return raw === "table" ? "table" : "cards";
  } catch {
    return "cards";
  }
}

export function writeMyTasksLayout(layout: MyTasksLayout) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MY_TASKS_LAYOUT_KEY, layout);
}

export function readMyTasksSort(): MyTasksSort {
  if (typeof window === "undefined") return "dueAsc";
  try {
    const raw = window.localStorage.getItem(MY_TASKS_SORT_KEY);
    if (raw === "dueDesc" || raw === "priority" || raw === "dueAsc") return raw;
    return "dueAsc";
  } catch {
    return "dueAsc";
  }
}

export function writeMyTasksSort(sort: MyTasksSort) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MY_TASKS_SORT_KEY, sort);
}

/** Matches `StatusPill` tones: Low=amber, Medium=blue, High=rose. */
export const TASK_PRIORITY_ACCENT: Record<TaskPriority, string> = {
  LOW: "border-l-amber-400 dark:border-l-amber-500",
  MEDIUM: "border-l-blue-400 dark:border-l-blue-500",
  HIGH: "border-l-rose-500 dark:border-l-rose-400",
};

export const TASK_PRIORITY_DOT: Record<TaskPriority, string> = {
  LOW: "bg-amber-500 dark:bg-amber-400",
  MEDIUM: "bg-blue-500 dark:bg-blue-400",
  HIGH: "bg-rose-500 dark:bg-rose-400",
};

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
  return apiPost<TeamTask[]>("/tasks", payload);
}

export function updateTask(id: string, actorUserId: string, payload: UpdateTaskPayload) {
  return apiPatch<TeamTask>(`/tasks/${id}`, { actorUserId, ...payload });
}

export function updateTaskStatus(id: string, status: TaskStatus, actorUserId: string) {
  return apiPatch<TeamTask>(`/tasks/${id}/status`, { status, actorUserId });
}

export function reviewTask(id: string, actorUserId: string) {
  return apiPatch<TeamTask>(`/tasks/${id}/review`, { actorUserId });
}

export function cancelTask(id: string, actorUserId: string) {
  return apiPatch<TeamTask>(`/tasks/${id}/cancel`, { actorUserId });
}

export function reassignTask(id: string, actorUserId: string, assignedToIds: string[]) {
  return apiPatch<TeamTask>(`/tasks/${id}/reassign`, { actorUserId, assignedToIds });
}

export function addTaskComment(id: string, actorUserId: string, body: string) {
  return apiPost<TeamTask>(`/tasks/${id}/comments`, { actorUserId, body });
}

export function addTaskAttachments(
  id: string,
  actorUserId: string,
  attachments: TaskAttachment[],
) {
  return apiPost<TeamTask>(`/tasks/${id}/attachments`, { actorUserId, attachments });
}

export async function filesToTaskAttachments(
  files: File[],
  maxSizeMB = TASK_ATTACHMENT_MAX_MB,
): Promise<TaskAttachment[]> {
  const attachments: TaskAttachment[] = [];
  for (const file of files) {
    assertTicketAttachmentFile(file, maxSizeMB);
    attachments.push({
      fileName: file.name,
      url: await readFileAsDataUrl(file),
    });
  }
  return attachments;
}
