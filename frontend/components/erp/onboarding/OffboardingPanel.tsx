"use client";

import { ResignationProgress } from "@/components/erp/requests/ResignationProgress";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useResignations } from "@/hooks/use-staff-requests";

export function OffboardingPanel() {
  const actor = useDashboardActor();
  const query = useResignations(actor.user?.id ?? null, actor.user?.role ?? null);
  const rows = (query.data ?? []).filter((row) => row.status !== "WITHDRAWN");

  return (
    <section className="mt-8 space-y-3">
      <div>
        <h2 className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Offboarding
        </h2>
        <p className="font-sans text-xs text-slate-500">
          Resignation records, notice remaining, and handover progress.
        </p>
      </div>
      {query.isLoading ? (
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      ) : query.isError ? (
        <p className="text-sm text-rose-600">Could not load offboarding records.</p>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-border">
          No active resignations.
        </p>
      ) : (
        rows.map((row) => (
          <div key={row.id} className="space-y-2">
            <ResignationProgress row={row} userId={actor.user?.id ?? ""} />
            <p className="font-sans text-xs text-slate-500">
              Joined {row.user.joinedAt ? row.user.joinedAt.slice(0, 10) : "—"} · Notice stage{" "}
              {row.noticeStage.replaceAll("_", " ").toLowerCase()}
            </p>
          </div>
        ))
      )}
    </section>
  );
}
