"use client";

import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  ANNUAL_SUBMISSION_STATUS_LABELS,
  formatShortIsoDate,
  type AnnualLeaveQuarterBlock,
  type MyAnnualLeavePlanResponse,
} from "@/lib/annual-leave-submission";

type Props = {
  plan: MyAnnualLeavePlanResponse;
  onOpen: () => void;
  onProceedQuarter?: (quarter: AnnualLeaveQuarterBlock, targetYear: number) => void;
  onChangeQuarter?: (quarter: AnnualLeaveQuarterBlock) => void;
};

export function AnnualLeaveBanner({
  plan,
  onOpen,
  onProceedQuarter,
  onChangeQuarter,
}: Props) {
  const {
    window,
    submission,
    targetYear,
    entitledDays,
    entitlementBasis,
    quarters = [],
    remainingChanges = 1,
  } = plan;

  // Hide banner completely if HR hasn't opened a window and employee has no submission
  if (!window && !submission) return null;

  const isRejected = submission?.status === "REJECTED";
  const isApproved = submission?.status === "APPROVED";
  const isPending = submission?.status === "PENDING";

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all hover:shadow-md dark:border-border dark:bg-card/90">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#071b3c] text-[#f4b700] shadow-sm dark:bg-[#f4b700]/15 dark:text-[#f4b700]">
            {isApproved ? (
              <CalendarCheck2 className="size-5" />
            ) : (
              <CalendarClock className="size-5" />
            )}
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-foreground">
                {targetYear} Annual Leave Plan
              </h2>
              {submission ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[submission.status]}`}
                >
                  {ANNUAL_SUBMISSION_STATUS_LABELS[submission.status]}
                </span>
              ) : window?.isOpen ? (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300">
                  Open
                </span>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-border dark:bg-muted dark:text-muted-foreground">
                  Closed
                </span>
              )}
              {isApproved && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-border dark:bg-muted/60 dark:text-slate-300">
                  {remainingChanges > 0
                    ? "1 change attempt left"
                    : "Change attempt used (1/1)"}
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-muted-foreground">
              Entitlement:{" "}
              <strong className="text-slate-800 dark:text-foreground">
                {entitledDays} days
              </strong>
              {entitlementBasis?.summary && (
                <span className="text-slate-500 dark:text-slate-400">
                  {" "}
                  ({entitlementBasis.summary})
                </span>
              )}
              {window && (
                <>
                  {" "}• Deadline:{" "}
                  <strong className="text-slate-800 dark:text-foreground">
                    {formatShortIsoDate(window.deadline)}
                  </strong>
                </>
              )}
              {submission && (
                <>
                  {" "}• Planned:{" "}
                  <strong className="text-slate-800 dark:text-foreground">
                    {submission.totalDays} day{submission.totalDays === 1 ? "" : "s"}
                  </strong>
                </>
              )}
            </p>

            {isRejected && submission.rejectionReason && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                HR feedback: {submission.rejectionReason}
              </p>
            )}
            {submission?.pendingChange?.status === "REJECTED" &&
              submission.pendingChange.rejectionReason && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  Quarter {submission.pendingChange.quarterIndex} change rejected:{" "}
                  {submission.pendingChange.rejectionReason}
                </p>
              )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpen}
          className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-xs sm:text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
            isRejected || (!submission && window?.isOpen)
              ? "btn-primary shadow-sm"
              : "btn-outline"
          }`}
        >
          {isRejected ? (
            <>
              <RotateCcw className="size-3.5" />
              Edit &amp; Resubmit
            </>
          ) : isApproved ? (
            "View Calendar"
          ) : isPending ? (
            "View / Edit Plan"
          ) : window?.isOpen ? (
            "Select Annual Leave"
          ) : (
            "Window Closed"
          )}
        </button>
      </div>

      {/* Planned Quarters strip once HR approves the annual leave plan */}
      {isApproved && quarters.length > 0 && (
        <div className="mt-4 grid gap-2.5 border-t border-slate-200/80 pt-3.5 sm:grid-cols-2 lg:grid-cols-3 dark:border-border">
          {quarters.map((q) => (
            <div
              key={q.quarterIndex}
              className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 ${
                q.status === "ACTION_REQUIRED"
                  ? "border-amber-300 bg-amber-50/80 dark:border-amber-700 dark:bg-amber-950/35"
                  : q.status === "CHANGE_PENDING"
                    ? "border-sky-300 bg-sky-50/80 dark:border-sky-700 dark:bg-sky-950/35"
                    : q.status === "CONFIRMED"
                      ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-slate-200/80 bg-slate-50/60 dark:border-border dark:bg-muted/30"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-foreground">
                    {q.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      q.status === "ACTION_REQUIRED"
                        ? "bg-amber-200 text-amber-900 dark:bg-amber-800/70 dark:text-amber-100"
                        : q.status === "CONFIRMED"
                          ? "bg-emerald-200 text-emerald-900 dark:bg-emerald-800/70 dark:text-emerald-100"
                          : q.status === "CHANGE_PENDING"
                            ? "bg-sky-200 text-sky-900 dark:bg-sky-800/70 dark:text-sky-100"
                            : q.status === "COMPLETED"
                              ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
                    }`}
                  >
                    {q.status === "ACTION_REQUIRED"
                      ? "Confirm Now"
                      : q.status === "CONFIRMED"
                        ? "Applied"
                        : q.status === "CHANGE_PENDING"
                          ? "Change Pending HR"
                          : q.status === "COMPLETED"
                            ? "Completed"
                            : "Scheduled"}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {q.startDate === q.endDate
                    ? formatShortIsoDate(q.startDate)
                    : `${formatShortIsoDate(q.startDate)} – ${formatShortIsoDate(q.endDate)}`}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-muted-foreground">
                  {q.workingDays} working day{q.workingDays === 1 ? "" : "s"} · Reminder{" "}
                  {formatShortIsoDate(q.reminderDate)}
                </p>
              </div>

              {(q.status === "ACTION_REQUIRED" || q.status === "UPCOMING") && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {onProceedQuarter && (
                    <button
                      type="button"
                      onClick={() => onProceedQuarter(q, targetYear)}
                      className="btn-primary inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-medium cursor-pointer"
                    >
                      Proceed &amp; Apply
                      <ArrowRight className="size-3" />
                    </button>
                  )}
                  {onChangeQuarter && q.canRequestChange && (
                    <button
                      type="button"
                      onClick={() => onChangeQuarter(q)}
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-950/50 cursor-pointer"
                    >
                      <RefreshCw className="size-3" />
                      Change (1 left)
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
