"use client";

import { useState } from "react";
import { toast } from "sonner";
import { OffboardingTimeline } from "@/components/erp/requests/OffboardingTimeline";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWithdrawResignation } from "@/hooks/use-staff-requests";
import {
  RESIGNATION_STATUS_LABELS,
  type ResignationRecord,
} from "@/lib/staff-requests";
import { formatStaffCardName } from "@/lib/users";
import { modalSheetFooterClass } from "@/lib/modal-sheet";

export function ResignationProgress({
  row,
  userId,
  showEmployeeActions = false,
}: {
  row: ResignationRecord;
  userId: string;
  showEmployeeActions?: boolean;
}) {
  const withdraw = useWithdrawResignation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-sans text-xs font-medium uppercase tracking-wide text-slate-500">
            Resignation progress
          </p>
          <h2 className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatStaffCardName(row.user)}
          </h2>
          <p className="font-sans text-xs text-slate-500">
            {row.user.employeeId ?? "No staff ID"} · {row.user.department?.name ?? "No department"} ·{" "}
            {row.user.designation ?? "No designation"}
          </p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {RESIGNATION_STATUS_LABELS[row.status]}
        </span>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="Submitted" value={new Date(row.submittedAt).toLocaleString()} />
        <Info label="Last working day" value={row.lastWorkingDay} />
        <Info label="Asset handover" value={new Date(row.handoverAt).toLocaleString()} />
        <Info
          label="Notice remaining"
          value={`${row.remainingNoticeDays} working day${row.remainingNoticeDays === 1 ? "" : "s"}`}
        />
      </dl>

      <div className="mt-4">
        <OffboardingTimeline row={row} />
      </div>

      {showEmployeeActions ? (
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-border dark:bg-muted/30">
          {row.canWithdraw ? (
            <>
              <p className="font-sans text-sm text-slate-700 dark:text-slate-200">
                You can withdraw this resignation for {row.remainingWithdrawalDays} more working day
                {row.remainingWithdrawalDays === 1 ? "" : "s"}.
              </p>
              <WriteButton
                className="mt-3 h-10 rounded-lg border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-700 hover:scale-[1.02] active:scale-[0.98] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                onClick={() => setOpen(true)}
              >
                Withdraw resignation
              </WriteButton>
            </>
          ) : (
            <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
              The withdrawal window has closed. Your supervisor, Administration, and IT can now
              complete the offboarding handovers. One hour after the last working day ends, the
              profile is marked Resigned.
            </p>
          )}
        </div>
      ) : null}

      {row.progressPercent === 100 && row.status !== "RESIGNED" ? (
        <p className="mt-3 font-sans text-sm text-slate-700 dark:text-slate-200">
          Please visit HR to complete the final resignation formalities.
        </p>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Withdraw resignation</DialogTitle>
            <DialogDescription>
              Tell HR why you are withdrawing. Your profile stays active.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="withdraw-reason">Reason for withdrawal</Label>
            <Textarea
              id="withdraw-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
            />
          </div>
          <DialogFooter className={modalSheetFooterClass}>
            <WriteButton
              pending={withdraw.isPending}
              className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto sm:rounded-lg"
              onClick={async () => {
                if (reason.trim().length < 3) {
                  toast.error("Enter a withdrawal reason");
                  return;
                }
                try {
                  await withdraw.mutateAsync({ id: row.id, userId, reason: reason.trim() });
                  setOpen(false);
                  setReason("");
                } catch {
                  // toast already shown
                }
              }}
            >
              Confirm withdrawal
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-sans text-[11px] text-slate-500">{label}</dt>
      <dd className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">{value}</dd>
    </div>
  );
}
