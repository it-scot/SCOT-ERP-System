"use client";

import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  CalendarDays,
  CalendarRange,
  Clock3,
  Download,
  FileText,
  Hourglass,
  Paperclip,
  UserRound,
} from "lucide-react";
import { LeaveProgress, leaveRejectedBy } from "@/components/erp/leave/LeaveProgress";
import { LeaveStatusBadge } from "@/components/erp/leave/LeaveStatusBadge";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import { useCancelLeave, useLeaveRequest } from "@/hooks/use-leave";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import {
  formatLeaveDateRange,
  formatLeaveDateTime,
  formatLeaveDuration,
  formatLeaveStaffName,
  isPendingLeave,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
} from "@/lib/leave";
import { downloadFromUrl } from "@/lib/profile";

export function LeaveDrawer({
  request,
  userId,
  actorUserId,
  onClose,
  mode = "own",
  reviewFor,
  approveLabel = "Approve",
  approving = false,
  onApprove,
  onReject,
}: {
  request: LeaveRequest | null;
  userId: string;
  actorUserId?: string | null;
  onClose: () => void;
  mode?: "own" | "review";
  reviewFor?: "hod" | "hr";
  approveLabel?: string;
  approving?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}) {
  const cached = useRef<LeaveRequest | null>(request);
  if (request) cached.current = request;
  const display = request ?? cached.current;
  const open = Boolean(request);
  useAutoReadNotifications(
    actorUserId ?? userId,
    open && display ? { leaveRequestId: display.id } : null,
  );
  const detailQuery = useLeaveRequest(display?.id ?? null, userId);
  const cancel = useCancelLeave(userId);
  const [confirm, setConfirm] = useState(false);
  if (!display) return null;
  const detail = {
    ...display,
    ...detailQuery.data,
    user: detailQuery.data?.user ?? display.user,
  };
  const pending = isPendingLeave(detail.status);
  const canReview =
    mode === "review" &&
    reviewFor === "hod" &&
    (detail.status === "PENDING_SUPERVISOR" || detail.status === "PENDING_HOD");

  const eyebrow =
    mode === "own" ? "My leave" : reviewFor === "hr" ? "Leave register" : "Leave approval";

  const staffName = formatLeaveStaffName(detail.user);
  const subtitle =
    mode === "review" && detail.user
      ? `${staffName}${detail.user.employeeId ? ` · ${detail.user.employeeId}` : ""}`
      : formatLeaveDuration(detail);

  const remove = async () => {
    try {
      await cancel.mutateAsync(detail.id);
      setConfirm(false);
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ViewDrawerChrome
      open={open}
      onClose={onClose}
      labelledBy="leave-detail-title"
      panelClassName="z-[80] max-w-md sm:max-w-lg"
    >
        <DrawerDarkHeader
          eyebrow={eyebrow}
          title={LEAVE_TYPE_LABELS[detail.type]}
          subtitle={subtitle}
          icon={CalendarDays}
          onClose={onClose}
          badges={
            <>
              <LeaveStatusBadge status={detail.status} />
              <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
                {formatLeaveDuration(detail)}
              </span>
            </>
          }
        />

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <DrawerSection title="Progress" icon={Hourglass} delay={0.02}>
            <LeaveProgress status={detail.status} />
          </DrawerSection>

          {detail.status === "APPROVED" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.28 }}
              className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-gold/10 px-4 py-3 dark:border-amber-900/60 dark:from-amber-950/40 dark:to-gold/5"
            >
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                <CalendarDays className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="font-sans text-xs font-semibold tracking-wide text-amber-800 uppercase dark:text-amber-200">
                  Google Calendar
                </p>
                <p className="mt-0.5 font-sans text-sm text-amber-800/90 dark:text-amber-200/90">
                  Remember to set your calendar to Out of Office for these dates.
                </p>
              </div>
            </motion.div>
          )}

          {detail.status === "REJECTED" && detail.rejectionReason && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.28 }}
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/40"
            >
              <p className="font-sans text-xs font-medium text-rose-800 dark:text-rose-300">
                Rejected by {leaveRejectedBy(detail.status) ?? "Supervisor"}
              </p>
              <p className="mt-1 font-sans text-sm text-rose-700 dark:text-rose-400">
                {detail.rejectionReason}
              </p>
            </motion.div>
          )}

          {detail.status === "CANCELLED" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.28 }}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-sans text-sm text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300"
            >
              This request was cancelled and did not deduct from your balance.
            </motion.div>
          )}

          <DrawerSection title="Details" delay={0.08}>
            <div className="space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DrawerMetaRow
                  icon={CalendarRange}
                  label="Dates"
                  value={formatLeaveDateRange(detail.startDate, detail.endDate)}
                />
                <DrawerMetaRow
                  icon={Clock3}
                  label="Duration"
                  value={formatLeaveDuration(detail)}
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DrawerMetaRow
                  icon={Hourglass}
                  label="Applied on"
                  value={formatLeaveDateTime(detail.createdAt)}
                />
                <DrawerMetaRow
                  icon={UserRound}
                  label="Supervisor"
                  value={hodDetailValue(detail)}
                  tone={
                    detail.status === "REJECTED"
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                      : detail.status === "APPROVED"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : undefined
                  }
                />
              </div>
            </div>
          </DrawerSection>

          <DrawerSection title="Reason" icon={FileText} delay={0.12}>
            <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {detail.reason}
            </p>
          </DrawerSection>

          {detail.attachmentUrl && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.28 }}
            >
              <button
                type="button"
                onClick={() => downloadFromUrl(detail.attachmentUrl!, `leave-${detail.id}`)}
                className="btn-outline inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm cursor-pointer sm:w-auto"
              >
                <Paperclip className="size-4" />
                View attachment
                <Download className="size-3.5 opacity-60" />
              </button>
            </motion.div>
          )}
        </div>

        {canReview && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200/80 bg-muted/30 px-4 py-4 sm:px-5 dark:border-border">
            <button
              type="button"
              onClick={onReject}
              className="h-9 rounded-lg border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Decline
            </button>
            <WriteButton
              type="button"
              pending={approving}
              onClick={onApprove}
              className="btn-primary h-9 rounded-lg px-4 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {approving ? "Approving…" : approveLabel}
            </WriteButton>
          </div>
        )}

        {pending && mode === "own" && (
          <div className="border-t border-slate-200/80 bg-muted/30 px-4 py-4 sm:px-5 dark:border-border">
            {confirm ? (
              <div className="space-y-3">
                <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
                  Cancel this pending request? It will not deduct from your balance.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm(false)}
                    className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer"
                  >
                    Keep request
                  </button>
                  <WriteButton
                    type="button"
                    pending={cancel.isPending}
                    onClick={() => remove()}
                    className="h-9 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    {cancel.isPending ? "Cancelling…" : "Confirm cancel"}
                  </WriteButton>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirm(true)}
                className="h-9 w-full rounded-lg border border-rose-200 bg-rose-50 text-sm font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                Cancel request
              </button>
            )}
          </div>
        )}
    </ViewDrawerChrome>
  );
}

function hodDetailValue(detail: LeaveRequest): string {
  if (detail.status === "APPROVED") {
    const name = detail.hodApprovedBy
      ? formatLeaveStaffName(detail.hodApprovedBy)
      : null;
    const when = detail.hodApprovedAt
      ? formatLeaveDateTime(detail.hodApprovedAt)
      : null;
    if (name && when) return `${name} · ${when}`;
    if (name) return name;
    return "Approved";
  }

  if (detail.status === "REJECTED") {
    const name = detail.hodApprovedBy
      ? formatLeaveStaffName(detail.hodApprovedBy)
      : null;
    const when = formatLeaveDateTime(detail.updatedAt);
    if (name && when) return `${name} · Rejected ${when}`;
    if (name) return `${name} · Rejected`;
    if (when) return `Rejected · ${when}`;
    return "Rejected";
  }

  return "Pending";
}
