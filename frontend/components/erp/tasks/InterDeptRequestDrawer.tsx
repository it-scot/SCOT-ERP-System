"use client";

import { motion } from "framer-motion";
import { Download, Paperclip, Send, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { AssignInterDeptRequestDialog } from "@/components/erp/tasks/AssignInterDeptRequestDialog";
import { DeliverInterDeptRequestDialog } from "@/components/erp/tasks/DeliverInterDeptRequestDialog";
import { InterDeptStatusBadge } from "@/components/erp/tasks/InterDeptStatusBadge";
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
  useCancelInterDeptRequest,
  useInterDeptRequest,
  useUpdateInterDeptAssignmentStatus,
} from "@/hooks/use-inter-dept-requests";
import {
  canAssignInterDeptRequest,
  canCancelInterDeptRequest,
  canDeliverInterDeptRequest,
  INTER_DEPT_ASSIGNMENT_NEXT,
  INTER_DEPT_ASSIGNMENT_NEXT_LABEL,
  type InterDeptRequest,
} from "@/lib/inter-dept-requests";
import { downloadFromUrl } from "@/lib/profile";
import { formatTaskDate, formatTaskDateTime, TASK_PRIORITY_LABELS } from "@/lib/tasks";

export function InterDeptRequestDrawer({
  request,
  actorUserId,
  role,
  departmentId,
  onClose,
}: {
  request: InterDeptRequest;
  actorUserId: string;
  role: "requester" | "receiver" | "assignee";
  departmentId?: string | null;
  onClose: () => void;
}) {
  const detailQuery = useInterDeptRequest(request.id, actorUserId);
  const cancel = useCancelInterDeptRequest(actorUserId);
  const updateAssignment = useUpdateInterDeptAssignmentStatus(actorUserId);
  const detail = detailQuery.data ?? request;

  const myAssignment = detail.assignments.find((row) => row.assignedToId === actorUserId);
  const canCancel = role === "requester" && canCancelInterDeptRequest(detail.status);
  const canAssign = role === "receiver" && canAssignInterDeptRequest(detail.status);
  const canDeliver =
    role === "receiver" &&
    canDeliverInterDeptRequest(detail.status) &&
    detail.assignments.length > 0;
  const nextAssignmentStatus = myAssignment
    ? INTER_DEPT_ASSIGNMENT_NEXT[myAssignment.status]
    : undefined;

  const [assignOpen, setAssignOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  return (
    <>
      <motion.button
        type="button"
        aria-label="Close request details"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-labelledby="inter-dept-detail-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[80] flex h-dvh w-full max-w-md flex-col border-l bg-card shadow-2xl sm:max-w-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
              Inter-department request
            </p>
            <h2
              id="inter-dept-detail-title"
              className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              {detail.title}
            </h2>
            <p className="mt-1 font-sans text-sm text-slate-500">
              {detail.fromDepartment.name} → {detail.toDepartment.name}
            </p>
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
            <InterDeptStatusBadge status={detail.status} />
            <StatusPill status={TASK_PRIORITY_LABELS[detail.priority]} />
          </div>

          {(canAssign || canDeliver || canCancel) && (
            <div className="flex flex-wrap gap-2">
              {canAssign && (
                <button
                  type="button"
                  onClick={() => setAssignOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                >
                  <UserPlus className="size-3.5" />
                  Assign team
                </button>
              )}
              {canDeliver && (
                <button
                  type="button"
                  onClick={() => setDeliverOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                >
                  <Send className="size-3.5" />
                  Send result
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  Cancel request
                </button>
              )}
            </div>
          )}

          <dl className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-sm dark:border-border dark:bg-card/80">
            <Row label="Due date" value={formatTaskDate(detail.dueDate)} />
            <Row label="From" value={`${detail.fromHod.fullName} · ${detail.fromDepartment.name}`} />
            <Row label="To" value={`${detail.toHod.fullName} · ${detail.toDepartment.name}`} />
            <Row label="Created" value={formatTaskDateTime(detail.createdAt)} />
            {detail.deliveredAt && (
              <Row label="Delivered" value={formatTaskDateTime(detail.deliveredAt)} />
            )}
            {detail.cancelledAt && (
              <Row label="Cancelled" value={formatTaskDateTime(detail.cancelledAt)} />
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

          <AttachmentList title="Request attachments" files={detail.attachments} />

          {detail.assignments.length > 0 && (
            <div>
              <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
                Assignees
              </p>
              <div className="mt-2 space-y-2">
                {detail.assignments.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2.5 dark:border-border dark:bg-card/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                        {row.assignedTo.fullName}
                      </p>
                      {row.assignedTo.employeeId ? (
                        <p className="font-sans text-[11px] text-slate-500">
                          {row.assignedTo.employeeId}
                        </p>
                      ) : null}
                    </div>
                    <TaskStatusBadge
                      status={
                        row.status === "PENDING"
                          ? "PENDING"
                          : row.status === "IN_PROGRESS"
                            ? "IN_PROGRESS"
                            : "COMPLETED"
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {(detail.resultMessage || detail.resultAttachments.length > 0) && (
            <div className="space-y-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
              <p className="font-sans text-xs font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                Result
              </p>
              {detail.resultMessage ? (
                <p className="whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
                  {detail.resultMessage}
                </p>
              ) : null}
              <AttachmentList title="Result files" files={detail.resultAttachments} />
            </div>
          )}
        </div>

        {role === "assignee" && myAssignment && nextAssignmentStatus && (
          <div className="flex justify-end gap-2 border-t bg-muted/30 px-5 py-4">
            <button
              type="button"
              disabled={updateAssignment.isPending}
              onClick={() =>
                updateAssignment.mutate({
                  requestId: detail.id,
                  assignmentId: myAssignment.id,
                  status: nextAssignmentStatus,
                })
              }
              className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
            >
              {updateAssignment.isPending
                ? "Updating…"
                : INTER_DEPT_ASSIGNMENT_NEXT_LABEL[myAssignment.status]}
            </button>
          </div>
        )}
      </motion.aside>

      {canAssign && (
        <AssignInterDeptRequestDialog
          open={assignOpen}
          request={detail}
          actorUserId={actorUserId}
          departmentId={departmentId ?? detail.toDepartmentId}
          onClose={() => setAssignOpen(false)}
        />
      )}

      {canDeliver && (
        <DeliverInterDeptRequestDialog
          open={deliverOpen}
          request={detail}
          actorUserId={actorUserId}
          onClose={() => setDeliverOpen(false)}
        />
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this request?</AlertDialogTitle>
            <AlertDialogDescription>
              {detail.toHod.fullName} will be notified. You can only cancel before delivery.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>Keep request</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white hover:bg-rose-700"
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
              {cancel.isPending ? "Cancelling…" : "Cancel request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AttachmentList({
  title,
  files,
}: {
  title: string;
  files: Array<{ url: string; fileName: string }>;
}) {
  if (files.length === 0) return null;
  return (
    <div>
      <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">
        {title}
      </p>
      <div className="mt-2 space-y-2">
        {files.map((file) => (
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
