"use client";

import { motion } from "framer-motion";
import { CalendarDays, ChevronRight, Download, Paperclip } from "lucide-react";
import { LeaveStatusBadge } from "@/components/erp/leave/LeaveStatusBadge";
import {
  formatLeaveDateRange,
  formatLeaveDateTime,
  formatLeaveDuration,
  fetchLeaveRequest,
  formatLeaveStaffName,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
} from "@/lib/leave";
import { downloadFromUrl } from "@/lib/profile";
import { WriteButton } from "@/components/erp/WriteButton";
import { toast } from "sonner";

export function LeaveApprovalQueue({
  items,
  loading,
  error,
  mode,
  approvingId,
  onOpen,
  onApprove,
  onReject,
}: {
  items: LeaveRequest[];
  loading?: boolean;
  error?: boolean;
  mode: "hod" | "hr";
  approvingId?: string | null;
  onOpen: (request: LeaveRequest) => void;
  onApprove: (request: LeaveRequest) => void;
  onReject: (request: LeaveRequest) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
          Could not load leave approvals
        </p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
        <CalendarDays className="mx-auto size-8 text-slate-400" />
        <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          No pending leave requests
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
          {mode === "hod"
            ? "Applications from staff who report to you will appear here."
            : "Campus leave requests will appear here for HR to view."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 md:block">
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-left">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Dates</th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Applied</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
              {items.map((row) => (
                <tr
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(row)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpen(row);
                    }
                  }}
                  className="cursor-pointer border-b border-slate-100 last:border-0 transition-colors hover:bg-muted/60 dark:border-border/60 dark:hover:bg-muted/40"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {formatLeaveStaffName(row.user)}
                    </p>
                    <p className="font-sans text-xs text-slate-500">
                      {row.user?.employeeId ? `Staff ID ${row.user.employeeId}` : ""}
                      {row.user?.department?.name ? ` · ${row.user.department.name}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3">{LEAVE_TYPE_LABELS[row.type]}</td>
                  <td className="px-4 py-3">{formatLeaveDateRange(row.startDate, row.endDate)}</td>
                  <td className="px-4 py-3">{formatLeaveDuration(row)}</td>
                  <td className="px-4 py-3">
                    <LeaveStatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3">{formatLeaveDateTime(row.createdAt)}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      row={row}
                      mode={mode}
                      compact
                      approving={approvingId === row.id}
                      onOpen={onOpen}
                      onApprove={onApprove}
                      onReject={onReject}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-3 md:hidden">
      {items.map((row) => (
        <motion.article
          key={row.id}
          layout
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          role="button"
          tabIndex={0}
          onClick={() => onOpen(row)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onOpen(row);
            }
          }}
          className="cursor-pointer rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:bg-muted/50 hover:shadow-md dark:border-border dark:bg-card/90 dark:hover:bg-muted/40 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                {formatLeaveStaffName(row.user)}
              </p>
              <p className="mt-0.5 font-sans text-xs text-slate-500">
                {row.user?.employeeId ? `Staff ID ${row.user.employeeId}` : ""}
                {row.user?.department?.name ? ` · ${row.user.department.name}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LeaveStatusBadge status={row.status} />
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
                {LEAVE_TYPE_LABELS[row.type]}
              </span>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <Fact label="Dates" value={formatLeaveDateRange(row.startDate, row.endDate)} />
            <Fact label="Duration" value={formatLeaveDuration(row)} />
            <Fact label="Applied" value={formatLeaveDateTime(row.createdAt)} />
          </dl>

          {mode === "hr" && row.hodApprovedBy && (
            <p className="mt-3 font-sans text-xs text-slate-500">
              Supervisor {formatLeaveStaffName(row.hodApprovedBy)}
              {row.hodApprovedAt ? ` · ${formatLeaveDateTime(row.hodApprovedAt)}` : ""}
            </p>
          )}

          <div className="mt-3">
            <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Reason
            </p>
            <p className="mt-1 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">
              {row.reason}
            </p>
          </div>

          {(row.attachmentUrl || row.hasAttachment) && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void (async () => {
                  try {
                    const url =
                      row.attachmentUrl ??
                      (await fetchLeaveRequest(row.id, row.userId)).attachmentUrl;
                    if (!url) {
                      toast.error("This leave attachment is not available");
                      return;
                    }
                    downloadFromUrl(url, `leave-${row.id}`);
                  } catch (error) {
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "Could not download this attachment",
                    );
                  }
                })();
              }}
              className="btn-outline mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs cursor-pointer"
            >
              <Paperclip className="size-3.5" />
              View attachment
              <Download className="size-3 opacity-60" />
            </button>
          )}

          <div className="mt-4">
            <RowActions
              row={row}
              mode={mode}
              approving={approvingId === row.id}
              onOpen={onOpen}
              onApprove={onApprove}
              onReject={onReject}
            />
          </div>
        </motion.article>
      ))}
      </div>
    </div>
  );
}

function RowActions({
  row,
  mode,
  compact,
  approving,
  onOpen,
  onApprove,
  onReject,
}: {
  row: LeaveRequest;
  mode: "hod" | "hr";
  compact?: boolean;
  approving: boolean;
  onOpen: (request: LeaveRequest) => void;
  onApprove: (request: LeaveRequest) => void;
  onReject: (request: LeaveRequest) => void;
}) {
  const readOnly = mode === "hr";

  return (
    <div className={compact ? "flex flex-nowrap items-center justify-end gap-1.5" : "flex flex-wrap items-center justify-end gap-2"}>
      {!readOnly && (
        <>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onReject(row);
            }}
            className={
              compact
                ? "h-8 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                : "h-9 rounded-lg border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            }
          >
            Decline
          </button>
          <WriteButton
            type="button"
            pending={approving}
            onClick={(event) => {
              event.stopPropagation();
              onApprove(row);
            }}
            className={
              compact
                ? "btn-primary h-8 rounded-lg px-2.5 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                : "btn-primary h-9 rounded-lg px-4 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            }
          >
            {approving ? "Approving…" : "Approve"}
          </WriteButton>
        </>
      )}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen(row);
        }}
        className={
          compact
            ? "inline-flex h-8 items-center gap-0.5 rounded-lg px-1.5 text-xs font-medium text-slate-500 hover:bg-muted hover:text-navy dark:hover:text-gold"
            : "inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-muted hover:text-navy dark:hover:text-gold"
        }
      >
        View
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-sans text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-sans text-sm text-slate-800 dark:text-slate-100">{value}</dd>
    </div>
  );
}
