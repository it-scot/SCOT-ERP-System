"use client";

import { motion } from "framer-motion";
import {
  Download,
  MessageSquare,
  Paperclip,
  Pencil,
  UserRoundCog,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/components/erp/StatusPill";
import { EditTaskDialog } from "@/components/erp/tasks/EditTaskDialog";
import { ReassignTaskDialog } from "@/components/erp/tasks/ReassignTaskDialog";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
import { TaskStatusBadge } from "@/components/erp/tasks/TaskStatusBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useAddTaskAttachments,
  useAddTaskComment,
  useCancelTask,
  useReviewTask,
  useTask,
  useUpdateTaskStatus,
} from "@/hooks/use-tasks";
import { useSettings } from "@/hooks/use-settings";
import { downloadFromUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  canAddTaskAttachments,
  canCancelTask,
  canEditTask,
  canReassignTask,
  filesToTaskAttachments,
  formatAssigneeCount,
  formatTaskDate,
  formatTaskDateTime,
  resolveGroupAssignees,
  TASK_ATTACHMENT_ACCEPT,
  TASK_NEXT_LABEL,
  TASK_NEXT_STATUS,
  TASK_PRIORITY_LABELS,
  type TeamTask,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

export function TaskDrawer({
  task,
  actorUserId,
  mode,
  departmentId,
  onClose,
  onSelectAssignee,
}: {
  task: TeamTask;
  actorUserId: string;
  mode: "own" | "team";
  departmentId?: string | null;
  onClose: () => void;
  onSelectAssignee?: (taskId: string) => void;
}) {
  const detailQuery = useTask(task.id, actorUserId);
  const updateStatus = useUpdateTaskStatus(actorUserId);
  const review = useReviewTask(actorUserId);
  const cancel = useCancelTask(actorUserId);
  const addComment = useAddTaskComment(actorUserId);
  const addAttachments = useAddTaskAttachments(actorUserId);
  const settingsQuery = useSettings();

  const detail = detailQuery.data ?? task;
  const groupAssignees = resolveGroupAssignees(detail);
  const isMultiAssign = mode === "team" && groupAssignees.length > 1;
  const nextStatus = TASK_NEXT_STATUS[detail.status];
  const canUpdate = mode === "own" && Boolean(nextStatus);
  const canReview = mode === "team" && detail.status === "COMPLETED";
  const canEdit = mode === "team" && canEditTask(detail.status);
  const canCancel = mode === "team" && canCancelTask(detail.status);
  const canReassign = mode === "team" && canReassignTask(detail.status);
  const canUpload =
    mode === "own" &&
    detail.assignedToId === actorUserId &&
    canAddTaskAttachments(detail.status);
  const canComment =
    detail.status !== "CANCELLED" &&
    (mode === "team" || detail.assignedToId === actorUserId);

  const [editOpen, setEditOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [comment, setComment] = useState("");

  const maxMb = Math.max(
    settingsQuery.data?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB,
    settingsQuery.data?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB,
  );

  const submitComment = async () => {
    const body = comment.trim();
    if (!body) {
      toast.error("Write a comment first");
      return;
    }
    try {
      await addComment.mutateAsync({ id: detail.id, body });
      setComment("");
    } catch {
      // toast handled by mutation
    }
  };

  const onUpload = async (list: FileList | null) => {
    if (!list?.length) return;
    try {
      const attachments = await filesToTaskAttachments(Array.from(list), maxMb);
      await addAttachments.mutateAsync({ id: detail.id, attachments });
    } catch (error) {
      if (error instanceof Error) toast.error(error.message);
    }
  };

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
          <div className="min-w-0">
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
                {isMultiAssign
                  ? formatAssigneeCount(groupAssignees.length)
                  : `${detail.assignedTo.fullName}${
                      detail.assignedTo.employeeId ? ` · ${detail.assignedTo.employeeId}` : ""
                    }`}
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

          {mode === "team" && (canEdit || canReassign || canCancel) && (
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                >
                  <Pencil className="size-3.5" />
                  Edit
                </button>
              )}
              {canReassign && (
                <button
                  type="button"
                  onClick={() => setReassignOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                >
                  <UserRoundCog className="size-3.5" />
                  Reassign
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  Cancel task
                </button>
              )}
            </div>
          )}

          <dl className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-sm dark:border-border dark:bg-card/80">
            <Row label="Due date" value={formatTaskDate(detail.dueDate)} />
            <Row label="Assigned by" value={detail.assignedBy.fullName} />
            {mode === "own" && <Row label="Assigned to" value={detail.assignedTo.fullName} />}
            {mode === "team" && !isMultiAssign && (
              <Row label="Assigned to" value={detail.assignedTo.fullName} />
            )}
            <Row label="Department" value={detail.department.name} />
            <Row label="Created" value={formatTaskDateTime(detail.createdAt)} />
            {detail.completedAt && (
              <Row label="Completed" value={formatTaskDateTime(detail.completedAt)} />
            )}
            {detail.cancelledAt && (
              <Row label="Cancelled" value={formatTaskDateTime(detail.cancelledAt)} />
            )}
          </dl>

          {isMultiAssign && (
            <div>
              <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
                Assignees
              </p>
              <div className="mt-2 space-y-2">
                {groupAssignees.map((row) => {
                  const active = row.taskId === detail.id;
                  return (
                    <button
                      key={row.taskId}
                      type="button"
                      onClick={() => onSelectAssignee?.(row.taskId)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                        active
                          ? "border-navy/30 bg-navy/5 dark:border-gold/40 dark:bg-gold/10"
                          : "border-slate-200/80 bg-white/70 hover:bg-muted/50 dark:border-border dark:bg-card/70",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                          {row.assignedTo.fullName}
                        </span>
                        {row.assignedTo.employeeId ? (
                          <span className="block truncate font-sans text-[11px] text-slate-500">
                            {row.assignedTo.employeeId}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <TaskStatusBadge status={row.status} />
                        {row.overdue ? (
                          <span className="font-sans text-[10px] text-rose-600 dark:text-rose-400">
                            Overdue
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 font-sans text-[11px] text-slate-500">
                Select an employee to view their comments, attachments, and actions.
              </p>
            </div>
          )}

          <div>
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
              Description
            </p>
            <p className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
              {detail.description || "No description provided."}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
                Attachments
              </p>
              {canUpload && (
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-muted">
                  <Paperclip className="size-3" />
                  {addAttachments.isPending ? "Uploading…" : "Upload"}
                  <input
                    type="file"
                    accept={TASK_ATTACHMENT_ACCEPT}
                    multiple
                    className="hidden"
                    disabled={addAttachments.isPending}
                    onChange={(event) => {
                      void onUpload(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            {detail.attachments.length === 0 ? (
              <p className="mt-2 font-sans text-sm text-slate-500">No attachments yet.</p>
            ) : (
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
            )}
            {canUpload && (
              <p className="mt-2 font-sans text-[11px] text-slate-500">
                JPG, PNG, WEBP, or PDF · max {maxMb} MB each
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
              <MessageSquare className="size-3.5" />
              Comments
            </p>
            <div className="space-y-3">
              {(detail.comments ?? []).length === 0 ? (
                <p className="font-sans text-sm text-slate-500">No comments yet.</p>
              ) : (
                (detail.comments ?? []).map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2.5 dark:border-border dark:bg-card/70"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-sans text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {row.author.fullName}
                      </p>
                      <p className="shrink-0 font-sans text-[11px] text-slate-500">
                        {formatTaskDateTime(row.createdAt)}
                      </p>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
                      {row.body}
                    </p>
                  </div>
                ))
              )}
            </div>
            {canComment && (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Add a comment…"
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={addComment.isPending}
                    onClick={() => void submitComment()}
                    className="h-8 rounded-lg border px-3 text-xs font-medium hover:bg-muted disabled:opacity-60"
                  >
                    {addComment.isPending ? "Posting…" : "Post comment"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {(canUpdate || canReview) && (
          <div className="flex flex-wrap justify-end gap-2 border-t bg-muted/30 px-5 py-4">
            {canUpdate && nextStatus && (
              <button
                type="button"
                disabled={updateStatus.isPending}
                onClick={() => updateStatus.mutate({ id: detail.id, status: nextStatus })}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {updateStatus.isPending ? "Updating…" : TASK_NEXT_LABEL[detail.status]}
              </button>
            )}
            {canReview && (
              <button
                type="button"
                disabled={review.isPending}
                onClick={() => review.mutate(detail.id)}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {review.isPending ? "Reviewing…" : "Mark as reviewed"}
              </button>
            )}
          </div>
        )}
      </motion.aside>

      {canEdit && (
        <EditTaskDialog
          open={editOpen}
          task={detail}
          actorUserId={actorUserId}
          onClose={() => setEditOpen(false)}
        />
      )}

      {canReassign && (
        <ReassignTaskDialog
          open={reassignOpen}
          task={detail}
          actorUserId={actorUserId}
          departmentId={departmentId ?? detail.departmentId}
          onClose={() => setReassignOpen(false)}
        />
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this task?</AlertDialogTitle>
            <AlertDialogDescription>
              {detail.assignedTo.fullName} will be notified. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={cancel.isPending}>
              Keep task
            </AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer bg-rose-600 text-white hover:bg-rose-700"
              disabled={cancel.isPending}
              onClick={(event) => {
                event.preventDefault();
                cancel.mutate(detail.id, {
                  onSuccess: () => {
                    setCancelOpen(false);
                    onClose();
                  },
                });
              }}
            >
              {cancel.isPending ? "Cancelling…" : "Cancel task"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
