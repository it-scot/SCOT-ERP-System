"use client";

import { CalendarCheck2, CalendarClock, RotateCcw } from "lucide-react";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  ANNUAL_SUBMISSION_STATUS_LABELS,
  formatShortIsoDate,
  type MyAnnualLeavePlanResponse,
} from "@/lib/annual-leave-submission";

type Props = {
  plan: MyAnnualLeavePlanResponse;
  onOpen: () => void;
};

export function AnnualLeaveBanner({ plan, onOpen }: Props) {
  const { window, submission, targetYear, entitledDays } = plan;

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
                {targetYear} Annual Leave Submission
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
            </div>

            <p className="text-xs text-slate-600 dark:text-muted-foreground">
              Entitlement: <strong className="text-slate-800 dark:text-foreground">{entitledDays} days</strong>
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
                  {" "}• Submitted:{" "}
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
            "View Approved Plan"
          ) : isPending ? (
            "View / Edit Plan"
          ) : (
            "Select Annual Leave"
          )}
        </button>
      </div>
    </div>
  );
}
