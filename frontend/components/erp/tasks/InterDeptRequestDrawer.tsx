"use client";

import { motion } from "framer-motion";
import { useRef } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  ArrowLeftRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Paperclip,
  Send,
  UserPlus,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { AssignInterDeptRequestDialog } from "@/components/erp/tasks/AssignInterDeptRequestDialog";
import { DeliverInterDeptRequestDialog } from "@/components/erp/tasks/DeliverInterDeptRequestDialog";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import { InterDeptStatusBadge } from "@/components/erp/tasks/InterDeptStatusBadge";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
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
import { useAutoReadNotifications } from "@/hooks/use-notifications";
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
import {
  formatTaskDate,
  formatTaskDateTime,
  formatTaskDueRelative,
  TASK_PRIORITY_LABELS,
} from "@/lib/tasks";
import { formatStaffCardName, ROLE_LABELS, type Role } from "@/lib/users";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function InterDeptRequestDrawer({
  request,
  actorUserId,
  role,
  departmentId,
  onClose,
}: {
  request: InterDeptRequest | null;
  actorUserId: string;
  role: "requester" | "receiver" | "assignee";
  departmentId?: string | null;
  onClose: () => void;
}) {
  const cached = useRef<InterDeptRequest | null>(request);
  if (request) cached.current = request;
  const row = request ?? cached.current;
  const open = Boolean(request);
  useAutoReadNotifications(
    actorUserId,
    open && row ? { interDeptRequestId: row.id } : null,
  );
  const detailQuery = useInterDeptRequest(row?.id ?? null, actorUserId);
  const cancel = useCancelInterDeptRequest(actorUserId);
  const updateAssignment = useUpdateInterDeptAssignmentStatus(actorUserId);

  const [assignOpen, setAssignOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!row) return null;

  const detail = detailQuery.data ?? row;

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

  const dueRelative = formatTaskDueRelative(detail.dueDate);
  const dueLabel = dueRelative
    ? `${formatTaskDate(detail.dueDate)} · ${dueRelative}`
    : formatTaskDate(detail.dueDate);

  return (
    <>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        labelledBy="inter-dept-detail-title"
        panelClassName="z-[80] max-w-md sm:max-w-lg"
      >
        <DrawerDarkHeader
          eyebrow="Inter-department request"
          title={detail.title}
          subtitle={`${detail.fromDepartment.name} → ${detail.toDepartment.name}`}
          icon={ArrowLeftRight}
          onClose={onClose}
          trailing={
            <RefreshingIndicator
              active={detailQuery.isFetching && !detailQuery.isLoading}
            />
          }
          badges={
            <>
              <InterDeptStatusBadge status={detail.status} />
              <StatusPill status={TASK_PRIORITY_LABELS[detail.priority]} />
            </>
          }
        />

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {(canAssign || canDeliver || canCancel) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-wrap gap-2"
            >
              {canAssign && (
                <button
                  type="button"
                  onClick={() => setAssignOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] hover:bg-muted active:scale-[0.98] dark:border-border dark:bg-card/90"
                >
                  <UserPlus className="size-3.5" />
                  Assign team
                </button>
              )}
              {canDeliver && (
                <button
                  type="button"
                  onClick={() => setDeliverOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] hover:bg-muted active:scale-[0.98] dark:border-border dark:bg-card/90"
                >
                  <Send className="size-3.5" />
                  Send result
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <XCircle className="size-3.5" />
                  Cancel request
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
                <DrawerMetaRow icon={CalendarClock} label="Due date" value={dueLabel} />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DrawerMetaRow
                  icon={UserRound}
                  label="From"
                  value={`${formatStaffCardName(detail.fromHod)} · ${detail.fromDepartment.name}`}
                />
                <DrawerMetaRow
                  icon={Building2}
                  label="To"
                  value={`${formatStaffCardName(detail.toHod)} · ${detail.toDepartment.name}`}
                />
              </div>
              {(detail.deliveredAt || detail.cancelledAt) && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {detail.deliveredAt && (
                    <DrawerMetaRow
                      icon={CheckCircle2}
                      label="Delivered"
                      value={formatTaskDateTime(detail.deliveredAt)}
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

          <DrawerSection title="Description" icon={FileText} delay={0.08}>
            <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {detail.description || "No description provided."}
            </p>
          </DrawerSection>

          <AttachmentSection title="Request attachments" files={detail.attachments} delay={0.1} />

          {detail.assignments.length > 0 && (
            <DrawerSection title="Assignees" icon={Users} delay={0.12}>
              <ul className="space-y-2">
                {detail.assignments.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2.5 dark:border-border dark:bg-card/70"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy text-[11px] font-semibold text-white ring-2 ring-white dark:ring-card">
                        {initials(formatStaffCardName(row.assignedTo))}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                          {formatStaffCardName(row.assignedTo)}
                        </p>
                        <p className="truncate font-sans text-[11px] text-slate-500 dark:text-slate-400">
                          {ROLE_LABELS[row.assignedTo.role as Role] ?? row.assignedTo.role}
                        </p>
                      </div>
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
                  </li>
                ))}
              </ul>
            </DrawerSection>
          )}

          {(detail.resultMessage || detail.resultAttachments.length > 0) && (
            <DrawerSection
              title="Result"
              icon={Send}
              delay={0.14}
              className="border-emerald-200/70 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
            >
              {detail.resultMessage ? (
                <p className="whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
                  {detail.resultMessage}
                </p>
              ) : null}
              {detail.resultAttachments.length > 0 && (
                <div className={detail.resultMessage ? "mt-3" : undefined}>
                  <AttachmentList files={detail.resultAttachments} />
                </div>
              )}
            </DrawerSection>
          )}
        </div>

        {role === "assignee" && myAssignment && nextAssignmentStatus && (
          <div className="flex justify-end gap-2 border-t border-slate-200/80 bg-card/95 px-4 py-3 backdrop-blur dark:border-border sm:px-5">
            <WriteButton
              type="button"
              pending={updateAssignment.isPending}
              onClick={() =>
                updateAssignment.mutate({
                  requestId: detail.id,
                  assignmentId: myAssignment.id,
                  status: nextAssignmentStatus,
                })
              }
              className="btn-primary h-10 rounded-xl px-4 text-sm font-medium disabled:opacity-60"
            >
              {updateAssignment.isPending
                ? "Updating…"
                : INTER_DEPT_ASSIGNMENT_NEXT_LABEL[myAssignment.status]}
            </WriteButton>
          </div>
        )}
      </ViewDrawerChrome>

      {canAssign && (
        <AssignInterDeptRequestDialog
          open={assignOpen && open}
          request={detail}
          actorUserId={actorUserId}
          departmentId={departmentId ?? detail.toDepartmentId}
          onClose={() => setAssignOpen(false)}
        />
      )}

      {canDeliver && (
        <DeliverInterDeptRequestDialog
          open={deliverOpen && open}
          request={detail}
          actorUserId={actorUserId}
          onClose={() => setDeliverOpen(false)}
        />
      )}

      <AlertDialog open={cancelOpen && open} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this request?</AlertDialogTitle>
            <AlertDialogDescription>
              {formatStaffCardName(detail.toHod)} will be notified. You can only cancel before delivery.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>Keep request</AlertDialogCancel>
            <WriteButton
              type="button"
              pending={cancel.isPending}
              className={cn(buttonVariants(), "bg-rose-600 text-white hover:bg-rose-700")}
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
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AttachmentSection({
  title,
  files,
  delay,
}: {
  title: string;
  files: Array<{ url: string; fileName: string }>;
  delay?: number;
}) {
  if (files.length === 0) return null;
  return (
    <DrawerSection title={title} icon={Paperclip} delay={delay}>
      <AttachmentList files={files} />
    </DrawerSection>
  );
}

function AttachmentList({
  files,
}: {
  files: Array<{ url: string; fileName: string }>;
}) {
  return (
    <div className="space-y-2">
      {files.map((file) => (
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
  );
}
