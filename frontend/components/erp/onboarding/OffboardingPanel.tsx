"use client";

import { AlertTriangle, Handshake, Laptop, Package } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ResignationProgress } from "@/components/erp/requests/ResignationProgress";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useConfirmHandover,
  useHandoverAssets,
  useResignations,
  useWorkHandover,
} from "@/hooks/use-staff-requests";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import type { ResignationRecord } from "@/lib/staff-requests";

export function OffboardingPanel() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const role = actor.user?.role ?? null;
  const query = useResignations(userId, role);
  const work = useWorkHandover();
  const handover = useConfirmHandover();

  const [handoverTarget, setHandoverTarget] = useState<{
    row: ResignationRecord;
    kind: "admin" | "it";
  } | null>(null);
  const [assetState, setAssetState] = useState<
    Record<string, { returned: boolean; notes: string }>
  >({});

  const assetsQuery = useHandoverAssets(
    handoverTarget?.row.id ?? null,
    userId,
    handoverTarget?.kind ?? "admin",
    Boolean(handoverTarget),
  );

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
          const isHandoverPhase =
            row.status === "CONFIRMED" ||
            row.status === "COMPLETED" ||
            row.status === "RESIGNED";
          const canStartWork =
            isSupervisorView &&
            isHandoverPhase &&
            row.workHandoverStatus === "PENDING";
          const canCompleteWork =
            isSupervisorView &&
            isHandoverPhase &&
            row.workHandoverStatus === "INITIATED";
          const canConfirmAdmin =
            view === "ADMIN_LOGISTICS" &&
            isHandoverPhase &&
            row.adminHandoverStatus !== "COMPLETED";
          const canConfirmIt =
            view === "DI" &&
            isHandoverPhase &&
            row.itHandoverStatus !== "COMPLETED";
          const urgentLabel =
            canStartWork || canCompleteWork
              ? "Urgent · Work handover action required"
              : canConfirmAdmin
                ? "Urgent · Administration asset handover required"
                : canConfirmIt
                  ? "Urgent · IT asset handover required"
                  : null;

          return (
            <div key={row.id} className="space-y-2.5">
              {urgentLabel && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold tracking-wide text-rose-700 uppercase dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertTriangle className="size-3.5" />
                  {urgentLabel}
                </div>
              )}
              <ResignationProgress row={row} userId={userId ?? ""} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  Joined {row.user.joinedAt ? row.user.joinedAt.slice(0, 10) : "—"} · Notice stage{" "}
                  {row.noticeStage.replaceAll("_", " ").toLowerCase()}
                </p>
                {userId &&
                  role &&
                  (canStartWork ||
                    canCompleteWork ||
                    canConfirmAdmin ||
                    canConfirmIt) && (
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
                      {canConfirmAdmin && (
                        <WriteButton
                          className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                          onClick={() => {
                            setAssetState({});
                            setHandoverTarget({ row, kind: "admin" });
                          }}
                        >
                          <Package className="size-3.5" />
                          Administration asset handover
                        </WriteButton>
                      )}
                      {canConfirmIt && (
                        <WriteButton
                          className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                          onClick={() => {
                            setAssetState({});
                            setHandoverTarget({ row, kind: "it" });
                          }}
                        >
                          <Laptop className="size-3.5" />
                          IT asset handover
                        </WriteButton>
                      )}
                    </div>
                  )}
              </div>
            </div>
          );
        })
      )}

      <Dialog
        open={Boolean(handoverTarget)}
        onOpenChange={(open) => !open && setHandoverTarget(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {handoverTarget?.kind === "it"
                ? "IT asset handover"
                : "Administration asset handover"}
            </DialogTitle>
            <DialogDescription>
              Confirm every assigned asset has been returned, then submit.
            </DialogDescription>
          </DialogHeader>
          {assetsQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          ) : (assetsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-500">
              No assigned assets in this category. Click submit to mark handover complete.
            </p>
          ) : (
            <ul className="space-y-3">
              {assetsQuery.data?.map((item) => {
                const state = assetState[item.assignmentId] ?? {
                  returned: false,
                  notes: "",
                };
                return (
                  <li
                    key={item.assignmentId}
                    className="rounded-xl border border-slate-200/80 p-3 dark:border-border"
                  >
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.asset.assetCode} · {item.asset.name}
                    </p>
                    <p className="font-sans text-xs text-slate-500">
                      {item.asset.type} · {item.asset.brand} {item.asset.model}
                    </p>
                    <label className="mt-2 flex cursor-pointer items-center gap-2 font-sans text-sm">
                      <input
                        type="checkbox"
                        checked={state.returned}
                        onChange={(event) =>
                          setAssetState((current) => ({
                            ...current,
                            [item.assignmentId]: {
                              ...state,
                              returned: event.target.checked,
                            },
                          }))
                        }
                      />
                      Returned
                    </label>
                    <Textarea
                      className="mt-2"
                      placeholder="Condition / handover notes"
                      value={state.notes}
                      onChange={(event) =>
                        setAssetState((current) => ({
                          ...current,
                          [item.assignmentId]: {
                            ...state,
                            notes: event.target.value,
                          },
                        }))
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <DialogFooter className={modalSheetFooterClass}>
            <WriteButton
              pending={handover.isPending}
              className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
              onClick={async () => {
                if (!handoverTarget || !userId || !role) return;
                const assignedRows = assetsQuery.data ?? [];
                const items = assignedRows.map((item) => ({
                  assignmentId: item.assignmentId,
                  returned: assetState[item.assignmentId]?.returned ?? false,
                  notes: assetState[item.assignmentId]?.notes,
                }));
                if (items.some((item) => !item.returned)) {
                  toast.error("Mark every asset as returned");
                  return;
                }
                try {
                  await handover.mutateAsync({
                    id: handoverTarget.row.id,
                    actorUserId: userId,
                    actorRole: role,
                    kind: handoverTarget.kind,
                    items,
                  });
                  setHandoverTarget(null);
                } catch {
                  // toast already shown
                }
              }}
            >
              Submit handover confirmation
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
