"use client";

import { motion } from "framer-motion";
import { Download, Paperclip, X } from "lucide-react";
import { StatusPill } from "@/components/erp/StatusPill";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
import { TaskStatusBadge } from "@/components/erp/tasks/TaskStatusBadge";
import { useReviewTask, useTask, useUpdateTaskStatus } from "@/hooks/use-tasks";
import { downloadFromUrl } from "@/lib/profile";
import {
  formatTaskDate,
  formatTaskDateTime,
  TASK_NEXT_LABEL,
  TASK_NEXT_STATUS,
  TASK_PRIORITY_LABELS,
  type TeamTask,
} from "@/lib/tasks";

export function TaskDrawer({
  task,
  actorUserId,
  mode,
  onClose,
}: {
  task: TeamTask;
  actorUserId: string;
  mode: "own" | "team";
  onClose: () => void;
}) {
  const detailQuery = useTask(task.id, actorUserId);
  const updateStatus = useUpdateTaskStatus(actorUserId);
  const review = useReviewTask(actorUserId);
  const detail = detailQuery.data ?? task;
  const nextStatus = TASK_NEXT_STATUS[detail.status];
  const canUpdate = mode === "own" && Boolean(nextStatus);
  const canReview = mode === "team" && detail.status === "COMPLETED";

  return (
    <>
      <motion.button
        type="button"
        key="task-backdrop"
        aria-label="Close task details"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        key="task-panel"
        role="dialog"
        aria-labelledby="task-detail-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[80] flex h-dvh w-full max-w-md flex-col border-l bg-card shadow-2xl sm:max-w-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
              {mode === "team" ? "Team task" : "My task"}
            </p>
            <h2
              id="task-detail-title"
              className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              {detail.title}
            </h2>
            {mode === "team" && (
              <p className="mt-1 font-sans text-sm text-slate-500 dark:text-slate-400">
                {detail.assignedTo.fullName}
                {detail.assignedTo.employeeId ? ` · ${detail.assignedTo.employeeId}` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <RefreshingIndicator active={detailQuery.isFetching && !detailQuery.isLoading} />
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 place-items-center rounded-lg hover:bg-muted"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={detail.status} />
            <StatusPill status={TASK_PRIORITY_LABELS[detail.priority]} />
            {detail.overdue && <StatusPill status="Overdue" />}
          </div>

          <dl className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-sm dark:border-border dark:bg-card/80">
            <Row label="Due date" value={formatTaskDate(detail.dueDate)} />
            <Row label="Assigned by" value={detail.assignedBy.fullName} />
            {mode === "own" && <Row label="Assigned to" value={detail.assignedTo.fullName} />}
            <Row label="Department" value={detail.department.name} />
            <Row label="Created" value={formatTaskDateTime(detail.createdAt)} />
            {detail.completedAt && (
              <Row label="Completed" value={formatTaskDateTime(detail.completedAt)} />
            )}
          </dl>

          <div>
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
              Description
            </p>
            <p className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
              {detail.description || "No description provided."}
            </p>
          </div>

          {detail.attachments.length > 0 && (
            <div>
              <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
                Attachments
              </p>
              <div className="mt-2 space-y-2">
                {detail.attachments.map((file) => (
                  <button
                    key={`${file.fileName}-${file.url.slice(0, 24)}`}
                    type="button"
                    onClick={() => downloadFromUrl(file.url, file.fileName)}
                    className="flex w-full items-center gap-2 rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    <Paperclip className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                    <Download className="size-3.5 opacity-60" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {(canUpdate || canReview) && (
          <div className="flex flex-wrap justify-end gap-2 border-t bg-muted/30 px-5 py-4">
            {canUpdate && nextStatus && (
              <button
                type="button"
                disabled={updateStatus.isPending}
                onClick={() => updateStatus.mutate({ id: detail.id, status: nextStatus })}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:bg-primary"
              >
                {updateStatus.isPending ? "Updating…" : TASK_NEXT_LABEL[detail.status]}
              </button>
            )}
            {canReview && (
              <button
                type="button"
                disabled={review.isPending}
                onClick={() => review.mutate(detail.id)}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:bg-primary"
              >
                {review.isPending ? "Reviewing…" : "Mark as reviewed"}
              </button>
            )}
          </div>
        )}
      </motion.aside>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="font-sans text-xs text-slate-500">{label}</dt>
      <dd className="text-right font-sans text-sm text-slate-800 dark:text-slate-200">{value}</dd>
    </div>
  );
}
