"use client";

import { ArrowRight, BellRing, CalendarDays, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnnualLeaveSubmissionDialog } from "@/components/erp/leave/AnnualLeaveSubmissionDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAnnualLeaveReminders } from "@/hooks/use-annual-leave-submission";
import {
  formatShortIsoDate,
  type AnnualLeaveDueReminder,
} from "@/lib/annual-leave-submission";

const DISMISS_PREFIX = "scot_annual_reminder_dismissed_v1_";

/**
 * Global 1-month advance annual leave confirmation popup.
 * Triggers automatically when an employee has an approved annual leave quarter
 * starting within 1 month (e.g. June 19 for a July 19 Quarter 1 start) and has
 * not yet proceeded to apply or requested a 1-time change.
 */
export function AnnualLeaveReminderModal({
  userId,
  enabled,
}: {
  userId: string | null;
  enabled: boolean;
}) {
  const router = useRouter();
  const remindersQuery = useAnnualLeaveReminders(enabled ? userId : null);
  const [open, setOpen] = useState(false);
  const [activeReminder, setActiveReminder] =
    useState<AnnualLeaveDueReminder | null>(null);
  const [changingReminder, setChangingReminder] =
    useState<AnnualLeaveDueReminder | null>(null);

  const dueReminders = remindersQuery.data?.dueReminders ?? [];

  // Reset modal state cleanly when switching accounts / views
  useEffect(() => {
    setOpen(false);
    setActiveReminder(null);
    setChangingReminder(null);
  }, [userId, enabled]);

  useEffect(() => {
    if (!enabled || !userId || dueReminders.length === 0) return;
    const nextUndismissed = dueReminders.find((rem) => {
      const key = `${DISMISS_PREFIX}${userId}_${rem.quarter.reminderKey}`;
      try {
        return window.sessionStorage.getItem(key) !== "1";
      } catch {
        return true;
      }
    });
    if (!nextUndismissed) return;
    setActiveReminder(nextUndismissed);
    setOpen(true);
  }, [dueReminders, enabled, userId]);

  const dismiss = () => {
    if (userId && activeReminder) {
      try {
        window.sessionStorage.setItem(
          `${DISMISS_PREFIX}${userId}_${activeReminder.quarter.reminderKey}`,
          "1",
        );
      } catch {
        // Ignore storage failures
      }
    }
    setOpen(false);
  };

  if (!enabled || !userId) return null;

  return (
    <>
      <Dialog
        open={open && Boolean(activeReminder)}
        onOpenChange={(next) => {
          if (!next) dismiss();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {activeReminder && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700] shadow-xs">
                    <BellRing className="size-5" />
                  </span>
                  <div>
                    <DialogTitle className="text-base font-bold text-slate-900 dark:text-foreground">
                      Annual Leave Confirmation — {activeReminder.quarter.label}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-500 dark:text-muted-foreground">
                      1-month advance submission reminder ({activeReminder.targetYear})
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-3 py-1">
                <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                  Your planned annual leave for{" "}
                  <strong>{activeReminder.quarter.label}</strong> starts on{" "}
                  <strong>{formatShortIsoDate(activeReminder.quarter.startDate)}</strong>{" "}
                  ({activeReminder.quarter.workingDays} working day
                  {activeReminder.quarter.workingDays === 1 ? "" : "s"} based on your
                  allocated shift). If you are ready to proceed with your planned dates,
                  continue to <strong>Apply Annual Leave</strong> for Quarter{" "}
                  {activeReminder.quarter.quarterIndex}.
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1.5 dark:border-border dark:bg-muted/30">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-foreground">
                    <CalendarDays className="size-4 text-[#224c94] dark:text-[#f4b700]" />
                    <span>
                      {formatShortIsoDate(activeReminder.quarter.startDate)} –{" "}
                      {formatShortIsoDate(activeReminder.quarter.endDate)} (
                      {activeReminder.quarter.workingDays} working days)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-muted-foreground">
                    Entitlement: <strong>{activeReminder.entitledDays} days</strong>
                    {activeReminder.entitlementBasis?.summary
                      ? ` · ${activeReminder.entitlementBasis.summary}`
                      : ""}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-muted-foreground">
                    {activeReminder.remainingChanges > 0
                      ? `Need to move ${activeReminder.quarter.label}? You have 1 one-time change attempt available for ${activeReminder.targetYear}.`
                      : `You have already used your 1-time annual leave change for ${activeReminder.targetYear}.`}
                  </p>
                </div>
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
                <button
                  type="button"
                  onClick={dismiss}
                  className="btn-outline h-9 rounded-lg px-3.5 text-xs font-medium cursor-pointer"
                >
                  Remind me later
                </button>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {activeReminder.quarter.canRequestChange &&
                    activeReminder.remainingChanges > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const current = activeReminder;
                          dismiss();
                          setChangingReminder(current);
                        }}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200 cursor-pointer"
                      >
                        <RefreshCw className="size-3.5" />
                        Change Quarter (1 Left)
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      const q = activeReminder.quarter.quarterIndex;
                      const yr = activeReminder.targetYear;
                      dismiss();
                      router.push(
                        `/leaves?apply=1&annualQuarter=${q}&annualYear=${yr}`,
                      );
                    }}
                    className="btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold cursor-pointer"
                  >
                    Proceed to Apply
                    <ArrowRight className="size-3.5" />
                  </button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {changingReminder && (
        <AnnualLeaveSubmissionDialog
          open={Boolean(changingReminder)}
          onOpenChange={(next) => {
            if (!next) setChangingReminder(null);
          }}
          userId={userId}
          plan={changingReminder.plan}
          changeQuarter={changingReminder.quarter}
        />
      )}
    </>
  );
}
