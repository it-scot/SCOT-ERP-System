"use client";

import { Users } from "lucide-react";
import {
  resolveGroupAssignees,
  type TaskGroupAssignee,
  type TeamTask,
} from "@/lib/tasks";
import { formatStaffCardName, ROLE_LABELS, type Role } from "@/lib/users";
import { cn } from "@/lib/utils";

function roleLabel(role: string) {
  return ROLE_LABELS[role as Role] ?? role;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function TaskAssigneesList({
  task,
  activeTaskId,
  selectable,
  onSelect,
  className,
}: {
  task: TeamTask;
  activeTaskId?: string;
  /** When true (HOD multi-assign), rows switch the focused assignee. */
  selectable?: boolean;
  onSelect?: (taskId: string) => void;
  className?: string;
}) {
  const assignees = resolveGroupAssignees(task);
  if (assignees.length === 0) return null;

  return (
    <div className={className}>
      <ul className="space-y-2">
        {assignees.map((row) => {
          const active = row.taskId === (activeTaskId ?? task.id);
          const content = (
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy text-[11px] font-semibold text-white ring-2 ring-white dark:ring-card">
                {initials(formatStaffCardName(row.assignedTo))}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatStaffCardName(row.assignedTo)}
                </span>
                <span className="block truncate font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  {roleLabel(row.assignedTo.role)}
                </span>
              </span>
            </div>
          );

          if (selectable && onSelect) {
            return (
              <li key={row.taskId}>
                <button
                  type="button"
                  onClick={() => onSelect(row.taskId)}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2.5 text-left transition-colors",
                    active
                      ? "border-navy/30 bg-navy/5 dark:border-gold/40 dark:bg-gold/10"
                      : "border-slate-200/80 bg-white/70 hover:bg-muted/50 dark:border-border dark:bg-card/70",
                  )}
                >
                  {content}
                </button>
              </li>
            );
          }

          return (
            <li
              key={row.taskId}
              className="rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2.5 dark:border-border dark:bg-card/70"
            >
              {content}
            </li>
          );
        })}
      </ul>
      {selectable && assignees.length > 1 ? (
        <p className="mt-2 font-sans text-[11px] text-slate-500 dark:text-slate-400">
          Select an assignee to view their comments, attachments, and actions.
        </p>
      ) : null}
    </div>
  );
}

/** Overlapping initials avatars + count for cards / table rows (multi-assign only). */
export function TaskAssigneesPreview({
  assignees,
  className,
  maxAvatars = 3,
}: {
  assignees: TaskGroupAssignee[];
  className?: string;
  maxAvatars?: number;
}) {
  if (assignees.length <= 1) return null;

  const preview = assignees.slice(0, maxAvatars);
  const overflow = assignees.length - preview.length;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="flex -space-x-2">
        {preview.map((row) => (
          <span
            key={row.taskId}
            title={formatStaffCardName(row.assignedTo)}
            className="grid size-7 place-items-center rounded-full border-2 border-white bg-navy text-[10px] font-semibold text-white dark:border-card"
          >
            {initials(formatStaffCardName(row.assignedTo))}
          </span>
        ))}
        {overflow > 0 && (
          <span className="grid size-7 place-items-center rounded-full border-2 border-white bg-muted text-[10px] font-semibold text-slate-600 dark:border-card dark:text-slate-300">
            +{overflow}
          </span>
        )}
      </div>
      <span className="inline-flex items-center gap-1 font-sans text-xs text-slate-500 dark:text-slate-400">
        <Users className="size-3.5" />
        {assignees.length === 1 ? "1 employee" : `${assignees.length} employees`}
      </span>
    </div>
  );
}

export function taskAssigneesFromTask(task: TeamTask) {
  return resolveGroupAssignees(task);
}
