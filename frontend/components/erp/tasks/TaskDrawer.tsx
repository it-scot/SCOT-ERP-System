"use client";

import { motion } from "framer-motion";
import { useRef } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { useSubmitGuard, WriteButton } from "@/components/erp/WriteButton";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  MessageSquare,
  Paperclip,
  Pencil,
  UserRound,
  UserRoundCog,
  Users,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import { EditTaskDialog } from "@/components/erp/tasks/EditTaskDialog";
import { ReassignTaskDialog } from "@/components/erp/tasks/ReassignTaskDialog";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
import { TaskAssigneesList } from "@/components/erp/tasks/TaskAssigneesList";
import { TaskStatusBadge } from "@/components/erp/tasks/TaskStatusBadge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useAddTaskAttachments,
  useAddTaskComment,
  useCancelTask,
  useReviewTask,
  useTask,
  useUpdateTaskStatus,
} from "@/hooks/use-tasks";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useSettings } from "@/hooks/use-settings";
import { downloadFromUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  canAddTaskAttachments,
  canCancelTask,
  canEditTask,
  canReassignTask,
  filesToTaskAttachments,
  formatTaskDate,
  formatTaskDateTime,
  formatTaskDueRelative,
  resolveGroupAssignees,
  TASK_ATTACHMENT_ACCEPT,
  TASK_NEXT_LABEL,
  TASK_NEXT_STATUS,
  TASK_PRIORITY_LABELS,
  type TeamTask,
} from "@/lib/tasks";
import { formatStaffCardName } from "@/lib/users";

export function TaskDrawer({
  task,
  actorUserId,
  mode,
  departmentId,
  onClose,
  onSelectAssignee,
}: {
  task: TeamTask | null;
  actorUserId: string;
  mode: "own" | "team";
  departmentId?: string | null;
  onClose: () => void;
  onSelectAssignee?: (taskId: string) => void;
}) {
  const cached = useRef<TeamTask | null>(task);
  if (task) cached.current = task;
  const row = task ?? cached.current;
  const open = Boolean(task);
  useAutoReadNotifications(actorUserId, open && row ? { taskId: row.id } : null);
  const detailQuery = useTask(row?.id ?? null, actorUserId);
  const updateStatus = useUpdateTaskStatus(actorUserId);
  const review = useReviewTask(actorUserId);
  const cancel = useCancelTask(actorUserId);
  const addComment = useAddTaskComment(actorUserId);
  const addAttachments = useAddTaskAttachments(actorUserId);
  const uploadGuard = useSubmitGuard(addAttachments.isPending);
  const settingsQuery = useSettings();

  const [editOpen, setEditOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [comment, setComment] = useState("");

  const maxMb = Math.max(
    settingsQuery.data?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB,
    settingsQuery.data?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB,
  );

  if (!row) return null;

  const detail = detailQuery.data ?? row;
  const groupAssignees = resolveGroupAssignees(detail);
  const isMultiAssign = groupAssignees.length > 1;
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

  const dueRelative = formatTaskDueRelative(detail.dueDate);
  const dueLabel = dueRelative
    ? `${formatTaskDate(detail.dueDate)} · ${dueRelative}`
    : formatTaskDate(detail.dueDate);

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
    if (!list?.length || !detail) return;
    try {
      const attachments = await filesToTaskAttachments(Array.from(list), maxMb);
      await addAttachments.mutateAsync({ id: detail.id, attachments });
    } catch (error) {
      if (error instanceof Error) toast.error(error.message);
    }
  };

  return (
    <>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        labelledBy="task-detail-title"
        panelClassName="z-[80] max-w-md sm:max-w-lg"
      >
        <DrawerDarkHeader
          eyebrow={mode === "team" ? "Team task" : "My task"}
          title={detail.title}
          subtitle={
            isMultiAssign ? `${groupAssignees.length} assignees` : undefined
          }
          icon={ClipboardList}
          onClose={onClose}
          trailing={
            <RefreshingIndicator
              active={detailQuery.isFetching && !detailQuery.isLoading}
            />
          }
          badges={
            <>
              <TaskStatusBadge status={detail.status} />
              <StatusPill status={TASK_PRIORITY_LABELS[detail.priority]} />
              {detail.overdue && <StatusPill status="Overdue" />}
            </>
          }
        />

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {mode === "team" && (canEdit || canReassign || canCancel) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-wrap gap-2"
            >
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] hover:bg-muted active:scale-[0.98] dark:border-border dark:bg-card/90"
                >
                  <Pencil className="size-3.5" />
                  Edit
                </button>
              )}
              {canReassign && (
                <button
                  type="button"
                  onClick={() => setReassignOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] hover:bg-muted active:scale-[0.98] dark:border-border dark:bg-card/90"
                >
                  <UserRoundCog className="size-3.5" />
                  Reassign
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <XCircle className="size-3.5" />
                  Cancel task
                </button>
              )}
            </motion.div>
          )}

          <DrawerSection title="Details" delay={0.04}>
            <div className="space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DrawerMetaRow
                  icon={ClipboardList}
                  label="Created"
                  value={formatTaskDateTime(detail.createdAt)}
                />
                <DrawerMetaRow
                  icon={CalendarClock}
                  label="Due date"
                  value={dueLabel}
                  tone={
                    detail.overdue
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                      : undefined
                  }
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DrawerMetaRow
                  icon={UserRound}
                  label="From"
                  value={formatStaffCardName(detail.assignedBy)}
                />
                <DrawerMetaRow
                  icon={Building2}
                  label="To"
                  value={detail.department.name}
                />
              </div>
              {(detail.completedAt || detail.cancelledAt) && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {detail.completedAt && (
                    <DrawerMetaRow
                      icon={CheckCircle2}
                      label="Completed"
                      value={formatTaskDateTime(detail.completedAt)}
                      tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    />
                  )}
                  {detail.cancelledAt && (
                    <DrawerMetaRow
                      icon={XCircle}
                      label="Cancelled"
                      value={formatTaskDateTime(detail.cancelledAt)}
                      tone="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                    />
                  )}
                </div>
              )}
            </div>
          </DrawerSection>

          <DrawerSection title="Assignees" icon={Users} delay={0.08}>
            <TaskAssigneesList
              task={detail}
              activeTaskId={detail.id}
              selectable={mode === "team" && isMultiAssign}
              onSelect={onSelectAssignee}
            />
          </DrawerSection>

          <DrawerSection title="Description" icon={FileText} delay={0.1}>
            <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {detail.description || "No description provided."}
            </p>
          </DrawerSection>

          <DrawerSection
            title="Attachments"
            icon={Paperclip}
            delay={0.12}
            action={
              canUpload ? (
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-muted">
                  <Paperclip className="size-3" />
                  {addAttachments.isPending ? "Uploading…" : "Upload"}
                  <input
                    type="file"
                    accept={TASK_ATTACHMENT_ACCEPT}
                    multiple
                    className="hidden"
                    disabled={uploadGuard.pending}
                    onChange={(event) => {
                      const files = event.target.files;
                      event.target.value = "";
                      void uploadGuard.run(() => onUpload(files));
                    }}
                  />
                </label>
              ) : undefined
            }
          >
            {detail.attachments.length === 0 ? (
              <p className="font-sans text-sm text-slate-500">No attachments yet.</p>
            ) : (
              <div className="space-y-2">
                {detail.attachments.map((file) => (
                  <button
                    key={`${file.fileName}-${file.url.slice(0, 24)}`}
                    type="button"
                    onClick={() => downloadFromUrl(file.url, file.fileName)}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted dark:border-border dark:bg-card/70"
                  >
                    <Paperclip className="size-4 shrink-0 text-steel dark:text-gold" />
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
          </DrawerSection>

          <DrawerSection title="Comments" icon={MessageSquare} delay={0.14}>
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
                        {formatStaffCardName(row.author)}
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
                  className="w-full rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <div className="flex justify-end">
                  <WriteButton
                    type="button"
                    pending={addComment.isPending}
                    onClick={() => submitComment()}
                    className="h-9 rounded-xl border px-3 text-xs font-medium transition-transform hover:scale-[1.02] hover:bg-muted active:scale-[0.98] disabled:opacity-60"
                  >
                    {addComment.isPending ? "Posting…" : "Post comment"}
                  </WriteButton>
                </div>
              </div>
            )}
          </DrawerSection>
        </div>

        {(canUpdate || canReview) && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200/80 bg-card/95 px-4 py-3 backdrop-blur dark:border-border sm:px-5">
            {canUpdate && nextStatus && (
              <WriteButton
                type="button"
                pending={updateStatus.isPending}
                onClick={() => updateStatus.mutate({ id: detail.id, status: nextStatus })}
                className="btn-primary h-10 rounded-xl px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {updateStatus.isPending ? "Updating…" : TASK_NEXT_LABEL[detail.status]}
              </WriteButton>
            )}
            {canReview && (
              <WriteButton
                type="button"
                pending={review.isPending}
                onClick={() => review.mutate(detail.id)}
                className="btn-primary h-10 rounded-xl px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {review.isPending ? "Reviewing…" : "Mark as reviewed"}
              </WriteButton>
            )}
          </div>
        )}
      </ViewDrawerChrome>

      {canEdit && (
        <EditTaskDialog
          open={editOpen && open}
          task={detail}
          actorUserId={actorUserId}
          onClose={() => setEditOpen(false)}
        />
      )}

      {canReassign && (
        <ReassignTaskDialog
          open={reassignOpen && open}
          task={detail}
          actorUserId={actorUserId}
          departmentId={departmentId ?? detail.departmentId}
          onClose={() => setReassignOpen(false)}
        />
      )}

      <AlertDialog open={cancelOpen && open} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this task?</AlertDialogTitle>
            <AlertDialogDescription>
              {formatStaffCardName(detail.assignedTo)} will be notified. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={cancel.isPending}>
              Keep task
            </AlertDialogCancel>
            <WriteButton
              type="button"
              pending={cancel.isPending}
              className={cn(buttonVariants(), "cursor-pointer bg-rose-600 text-white hover:bg-rose-700")}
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
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
