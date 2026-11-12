"use client";

import { motion } from "framer-motion";
import { Download, Paperclip, X } from "lucide-react";
import { useState } from "react";
import { LeaveProgress, leaveRejectedBy } from "@/components/erp/leave/LeaveProgress";
import { LeaveStatusBadge } from "@/components/erp/leave/LeaveStatusBadge";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useCancelLeave, useLeaveRequest } from "@/hooks/use-leave";
import {
  formatLeaveDate,
  formatLeaveDateRange,
  formatLeaveDateTime,
  formatLeaveDuration,
  isPendingLeave,
  leaveSkipsHod,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
} from "@/lib/leave";
import { downloadFromUrl } from "@/lib/profile";

export function LeaveDrawer({
  request,
  userId,
  onClose,
  mode = "own",
  reviewFor,
  approveLabel = "Approve",
  approving = false,
  onApprove,
  onReject,
}: {
  request: LeaveRequest;
  userId: string;
  onClose: () => void;
  mode?: "own" | "review";
  reviewFor?: "hod" | "hr";
  approveLabel?: string;
  approving?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}) {
  const actor = useDashboardActor();
  const detailQuery = useLeaveRequest(request.id, userId);
  const cancel = useCancelLeave(userId);
  const [confirm, setConfirm] = useState(false);
  const detail = {
    ...request,
    ...detailQuery.data,
    user: detailQuery.data?.user ?? request.user,
  };
  const pending = isPendingLeave(detail.status);
  const ownerRole =
    detail.user?.role ?? (mode === "own" ? (actor.user?.role ?? actor.view) : undefined);
  const skipHod = leaveSkipsHod(detail, ownerRole);
  const canReview =
    mode === "review" &&
    ((reviewFor === "hr" && detail.status === "PENDING_HR") ||
      (reviewFor !== "hr" && detail.status === "PENDING_HOD"));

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
    <>
      <motion.button
        type="button"
        key="leave-backdrop"
        aria-label="Close leave details"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        key="leave-panel"
        role="dialog"
        aria-labelledby="leave-detail-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[80] flex h-dvh w-full max-w-md flex-col border-l bg-card shadow-2xl sm:max-w-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">Leave request</p>
            <h2
              id="leave-detail-title"
              className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              {LEAVE_TYPE_LABELS[detail.type]}
            </h2>
            {mode === "review" && detail.user?.fullName && (
              <p className="mt-1 font-sans text-sm text-slate-500 dark:text-slate-400">
                {detail.user.fullName}
                {detail.user.employeeId ? ` · ${detail.user.employeeId}` : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <LeaveStatusBadge status={detail.status} />
            <span className="font-sans text-xs text-slate-500">{formatLeaveDuration(detail)}</span>
          </div>

          <LeaveProgress
            status={detail.status}
            hodApprovedAt={detail.hodApprovedAt}
            skipHod={skipHod}
          />

          {detail.status === "REJECTED" && detail.rejectionReason && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/40">
              <p className="font-sans text-xs font-medium text-rose-800 dark:text-rose-300">
                Rejected by {leaveRejectedBy(detail.status, detail.hodApprovedAt, skipHod) ?? "approver"}
              </p>
              <p className="mt-1 font-sans text-sm text-rose-700 dark:text-rose-400">{detail.rejectionReason}</p>
            </div>
          )}

          {detail.status === "CANCELLED" && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-sans text-sm text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
              This request was cancelled and did not deduct from your balance.
            </p>
          )}

          {detail.status === "APPROVED" && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              Remember to set your Google Calendar to Out of Office.
            </p>
          )}

          <dl className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-sm dark:border-border dark:bg-card/80">
            <Row label="Dates" value={formatLeaveDateRange(detail.startDate, detail.endDate)} />
            <Row label="Duration" value={formatLeaveDuration(detail)} />
            <Row label="Applied on" value={formatLeaveDateTime(detail.createdAt)} />
            {detail.hodApprovedBy && (
              <Row
                label="HOD"
                value={`${detail.hodApprovedBy.fullName}${detail.hodApprovedAt ? ` · ${formatLeaveDateTime(detail.hodApprovedAt)}` : ""}`}
              />
            )}
            {detail.hrApprovedBy && (
              <Row
                label="HR"
                value={`${detail.hrApprovedBy.fullName}${detail.hrApprovedAt ? ` · ${formatLeaveDateTime(detail.hrApprovedAt)}` : ""}`}
              />
            )}
          </dl>

          <div>
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase">Reason</p>
            <p className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
              {detail.reason}
            </p>
          </div>

          {detail.attachmentUrl && (
            <button
              type="button"
              onClick={() => downloadFromUrl(detail.attachmentUrl!, `leave-${detail.id}`)}
              className="btn-outline inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer"
            >
              <Paperclip className="size-4" />
              View attachment
              <Download className="size-3.5 opacity-60" />
            </button>
          )}
        </div>

        {canReview && (
          <div className="flex flex-wrap justify-end gap-2 border-t bg-muted/30 px-5 py-4">
            <button
              type="button"
              onClick={onReject}
              className="h-9 rounded-lg border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Decline
            </button>
            <button
              type="button"
              disabled={approving}
              onClick={onApprove}
              className="btn-primary h-9 rounded-lg px-4 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {approving ? "Approving…" : approveLabel}
            </button>
          </div>
        )}

        {pending && mode === "own" && (
          <div className="border-t bg-muted/30 px-5 py-4">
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
                  <button
                    type="button"
                    disabled={cancel.isPending}
                    onClick={() => void remove()}
                    className="h-9 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    {cancel.isPending ? "Cancelling…" : "Confirm cancel"}
                  </button>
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
      </motion.aside>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="font-sans text-xs text-slate-500">{label}</dt>
      <dd className="text-right font-sans text-sm text-slate-800 dark:text-slate-100">{value}</dd>
    </div>
  );
}
