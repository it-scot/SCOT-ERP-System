"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useCreateOffDayWork,
  useDecideOffDayWork,
  useOffDayWork,
} from "@/hooks/use-attendance";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { colomboDateKey } from "@/lib/bookings";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const STATUS_CLASS: Record<string, string> = {
  PENDING:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
  APPROVED:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
  REJECTED:
    "bg-rose-50 text-rose-700 border border-rose-200 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200",
  CANCELLED:
    "bg-slate-50 text-slate-600 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
};

export function OffDayWorkPanel({
  canApply,
  canDecide,
}: {
  canApply: boolean;
  canDecide: boolean;
}) {
  const actor = useDashboardActor();
  const query = useOffDayWork(actor.user?.id ?? null, actor.user?.role ?? null);
  const createWork = useCreateOffDayWork();
  const decideWork = useDecideOffDayWork();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(colomboDateKey());
  const [reason, setReason] = useState("");
  const lastSubmit = useRef(0);

  const rows = query.data ?? [];
  const pending = useMemo(
    () => rows.filter((row) => row.status === "PENDING" && row.userId !== actor.user?.id),
    [actor.user?.id, rows],
  );
  const decided = useMemo(
    () =>
      rows.filter(
        (row) => row.status !== "PENDING" && row.userId !== actor.user?.id,
      ),
    [actor.user?.id, rows],
  );
  const mine = useMemo(
    () => rows.filter((row) => row.userId === actor.user?.id),
    [actor.user?.id, rows],
  );
  const visible = canDecide ? [...pending, ...mine, ...decided.slice(0, 8)] : mine;

  const submit = async () => {
    if (!actor.user) return;
    const now = Date.now();
    if (now - lastSubmit.current < 300) {
      toast.message("Please wait");
      return;
    }
    lastSubmit.current = now;
    if (reason.trim().length < 4) {
      toast.error("Add a short reason");
      return;
    }
    try {
      await createWork.mutateAsync({
        actorUserId: actor.user.id,
        actorRole: actor.user.role,
        date,
        reason: reason.trim(),
      });
      setOpen(false);
      setReason("");
    } catch {
      // Mutation hook already toasts.
    }
  };

  const decide = async (id: string, action: "approve" | "reject") => {
    if (!actor.user) return;
    try {
      await decideWork.mutateAsync({
        id,
        action,
        payload: { actorUserId: actor.user.id, actorRole: actor.user.role },
      });
    } catch {
      // Mutation hook already toasts.
    }
  };

  if (!canApply && !canDecide) return null;

  return (
    <section
      id="off-day-holiday-work"
      className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 sm:p-5"
    >
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Off-day/Holiday work
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            {canApply
              ? "Apply before coming in on a weekly off day or holiday. Approval opens that day as a normal working day."
              : "Approve staff requests so an off day or holiday opens as a working day."}
          </p>
        </div>
        {canApply ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center justify-center rounded-full bg-navy px-3 py-1.5 font-sans text-xs font-medium text-white transition hover:scale-[1.02] active:scale-[0.98] dark:bg-gold dark:text-navy"
          >
            Apply for Off-day/Holiday work
          </button>
        ) : null}
      </div>

      {query.isLoading ? (
        <div className="h-16 animate-pulse rounded-xl bg-muted" />
      ) : query.isError ? (
        <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
          Could not load off-day/holiday work requests.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      ) : visible.length === 0 ? (
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">No off-day/holiday work requests yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-border">
          {visible.map((row) => {
            const other = row.userId !== actor.user?.id;
            return (
              <li key={row.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                    {other && row.user ? `${formatStaffCardName(row.user)} · ` : ""}
                    {row.date}
                  </p>
                  <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{row.reason}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium",
                      STATUS_CLASS[row.status],
                    )}
                  >
                    {row.status}
                  </span>
                  {canDecide && other && row.status === "PENDING" ? (
                    <>
                      <button
                        type="button"
                        disabled={decideWork.isPending}
                        onClick={() => void decide(row.id, "approve")}
                        className="rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-gold dark:text-navy"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={decideWork.isPending}
                        onClick={() => void decide(row.id, "reject")}
                        className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700"
                      >
                        Reject
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply for Off-day/Holiday work</DialogTitle>
            <DialogDescription>
              Choose the off day or holiday and say why you need to work. Supervisor, HR, or DI can approve it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="grid gap-1 font-sans text-xs text-slate-500">
              Reason
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl border px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={createWork.isPending}
              onClick={() => void submit()}
              className="rounded-xl bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-gold dark:text-navy"
            >
              {createWork.isPending ? "Sending…" : "Send request"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
