"use client";

import { AlertTriangle, Handshake } from "lucide-react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ResignationProgress } from "@/components/erp/requests/ResignationProgress";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useResignations, useWorkHandover } from "@/hooks/use-staff-requests";

export function OffboardingPanel() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const role = actor.user?.role ?? null;
  const query = useResignations(userId, role);
  const work = useWorkHandover();

  const rows = (query.data ?? []).filter(
    (row) => row.status !== "WITHDRAWN" && row.userId !== userId,
  );
  const isSupervisorView = view === "HOD" || view === "COO";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isSupervisorView ? "Team Offboarding" : "Offboarding"}
        </h2>
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
          {isSupervisorView
            ? "Manage work handovers and track exit progress for your department team."
            : "Resignation records, notice remaining, and handover progress."}
        </p>
      </div>
      {query.isLoading ? (
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      ) : query.isError ? (
        <p className="text-sm text-rose-600">Could not load offboarding records.</p>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-500 dark:border-border">
          No active resignations.
        </p>
      ) : (
        rows.map((row) => {
          const canStartWork =
            isSupervisorView &&
            (row.status === "CONFIRMED" ||
              row.status === "COMPLETED" ||
              row.status === "RESIGNED") &&
            row.workHandoverStatus === "PENDING";
          const canCompleteWork =
            isSupervisorView &&
            (row.status === "CONFIRMED" ||
              row.status === "COMPLETED" ||
              row.status === "RESIGNED") &&
            row.workHandoverStatus === "INITIATED";
          const isUrgent = canStartWork || canCompleteWork;

          return (
            <div key={row.id} className="space-y-2.5">
              {isUrgent && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold tracking-wide text-rose-700 uppercase dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertTriangle className="size-3.5" />
                  Urgent · Work handover action required
                </div>
              )}
              <ResignationProgress row={row} userId={userId ?? ""} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Joined {row.user.joinedAt ? row.user.joinedAt.slice(0, 10) : "—"} · Notice stage{" "}
                  {row.noticeStage.replaceAll("_", " ").toLowerCase()}
                </p>
                {userId && role && (canStartWork || canCompleteWork) && (
                  <div className="flex flex-wrap gap-2">
                    {canStartWork && (
                      <WriteButton
                        pending={work.isPending}
                        className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                        onClick={async () => {
                          try {
                            await work.mutateAsync({
                              id: row.id,
                              actorUserId: userId,
                              actorRole: role,
                            });
                          } catch {
                            // toast already shown
                          }
                        }}
                      >
                        <Handshake className="size-3.5" />
                        Start work handover
                      </WriteButton>
                    )}
                    {canCompleteWork && (
                      <WriteButton
                        pending={work.isPending}
                        className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                        onClick={async () => {
                          try {
                            await work.mutateAsync({
                              id: row.id,
                              actorUserId: userId,
                              actorRole: role,
                              complete: true,
                            });
                          } catch {
                            // toast already shown
                          }
                        }}
                      >
                        <Handshake className="size-3.5" />
                        Complete work handover
                      </WriteButton>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
