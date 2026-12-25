"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/erp/AppShell";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import { StatusPill } from "@/components/erp/StatusPill";
import { WorkLogDialog } from "@/components/erp/di/WorkLogDialog";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDeleteWorkLog, useWorkLogs } from "@/hooks/use-work-logs";
import {
  formatLogDate,
  formatMinutesSpent,
  thisMonthRange,
  WORK_LOG_TYPE_LABELS,
  WORK_LOG_TYPES,
  type WorkLog,
  type WorkLogType,
} from "@/lib/work-logs";
import { DatePicker } from "@/components/ui/date-picker";

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

export function WorkLogWorkspace() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const month = thisMonthRange();
  const [from, setFrom] = useState(month.from);
  const [to, setTo] = useState(month.to);
  const [workType, setWorkType] = useState<string>("ALL");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WorkLog | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WorkLog | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (view !== "DI") router.replace("/");
  }, [ready, router, view]);

  const logsQuery = useWorkLogs({
    actorUserId,
    actorRole: view === "DI" ? "DI" : null,
    from,
    to,
    workType: workType === "ALL" ? undefined : (workType as WorkLogType),
  });
  const removeLog = useDeleteWorkLog();
  const logs = logsQuery.data ?? [];

  if (!ready || view !== "DI") return null;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="Digital Infrastructure" title="Work log">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
          className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <Plus className="size-4" /> Add log
        </button>
      </PageHeader>
      <p className="mb-5 flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
        <ClipboardList className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
        Optional daily records for maintenance, meetings, and other work that is not a ticket.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        <DatePicker value={from} onChange={setFrom} className={`${field} w-[10.5rem]`} aria-label="From date" />
        <DatePicker value={to} onChange={setTo} className={`${field} w-[10.5rem]`} aria-label="To date" />
        <select
          value={workType}
          onChange={(event) => setWorkType(event.target.value)}
          className={field}
          aria-label="Filter by work type"
        >
          <option value="ALL">All types</option>
          {WORK_LOG_TYPES.map((option) => (
            <option key={option} value={option}>
              {WORK_LOG_TYPE_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      {!actorUserId ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          Sign-in identity is still loading.
        </p>
      ) : logsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : logsQuery.isError ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load work logs.
        </p>
      ) : logs.length === 0 ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          No work logs in this date range.
        </p>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <article
              key={log.id}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-xs text-slate-500">{formatLogDate(log.date)}</p>
                  <h3 className="mt-1 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {log.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-wrap font-sans text-sm text-slate-600 dark:text-slate-300">
                    {log.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusPill status={WORK_LOG_TYPE_LABELS[log.workType]} />
                    <span className="text-xs text-slate-500">{formatMinutesSpent(log.minutesSpent)}</span>
                    {log.ticket && (
                      <span className="text-xs text-slate-500">
                        {log.ticket.ticketNo} · {log.ticket.title}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(log);
                      setDialogOpen(true);
                    }}
                    className="btn-ghost grid size-9 place-items-center rounded-lg border border-slate-200 dark:border-border"
                    aria-label="Edit work log"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(log)}
                    className="grid size-9 place-items-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    aria-label="Delete work log"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {actorUserId && (
        <WorkLogDialog
          open={dialogOpen}
          actorUserId={actorUserId}
          log={editing}
          onClose={() => {
            setDialogOpen(false);
            setEditing(null);
          }}
        />
      )}

      {pendingDelete && actorUserId && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70">
          <div className="flex w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:rounded-2xl">
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
              <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="px-4 pt-1 sm:px-5 sm:pt-5">
              <p className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                Delete this work log?
              </p>
              <p className="mt-2 break-words text-sm text-slate-500 [overflow-wrap:anywhere]">
                {pendingDelete.title}
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-200/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:px-5 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="btn-outline px-4 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={removeLog.isPending}
                onClick={() => {
                  removeLog.mutate(
                    { id: pendingDelete.id, actorUserId, actorRole: "DI" },
                    { onSuccess: () => setPendingDelete(null) },
                  );
                }}
                className="bg-rose-600 px-4 text-sm font-medium text-white disabled:opacity-60"
              >
                {removeLog.isPending ? "Deleting…" : "Delete"}
              </WriteButton>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
