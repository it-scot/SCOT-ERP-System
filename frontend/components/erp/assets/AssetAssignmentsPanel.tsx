"use client";

import { motion } from "framer-motion";
import { StatusPill } from "@/components/erp/StatusPill";
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { formatAssetDateTime, type Asset, type AssetAssignment, type AssetCategory } from "@/lib/assets";

export function AssetAssignmentsPanel({
  assignments,
  assets,
  loading,
  error,
  scope,
  onOpen,
  onAssign,
  onReturn,
}: {
  assignments: AssetAssignment[];
  assets: Asset[];
  loading: boolean;
  error: boolean;
  scope: AssetCategory;
  onOpen: (assetId: string) => void;
  onAssign: () => void;
  onReturn: (assignmentId: string) => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const scoped = assignments.filter((row) => {
    const asset = assets.find((item) => item.id === row.assetId);
    return (row.asset?.category ?? asset?.category) === scope;
  });
  const active = scoped.filter((row) => !row.returnedAt);

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">Could not load assignments</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs text-slate-500">{active.length} current {noun} assignment{active.length === 1 ? "" : "s"}</p>
        <button
          type="button"
          onClick={onAssign}
          className="inline-flex h-9 items-center rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
        >
          Assign asset
        </button>
      </div>

      {active.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">No current {noun} assignments</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90 md:block">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className="border-b bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
                <tr>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-4 py-3 font-medium">Assigned to</th>
                  <th className="px-4 py-3 font-medium">Issued</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {active.map((row) => {
                  const asset = assets.find((item) => item.id === row.assetId);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onOpen(row.assetId)}
                      className="cursor-pointer border-b last:border-0 hover:bg-muted/60 dark:border-border/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs text-slate-500">{row.asset?.assetCode ?? asset?.assetCode}</p>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{row.asset?.name ?? asset?.name}</p>
                      </td>
                      <td className="px-4 py-3">{row.user.fullName}</td>
                      <td className="px-4 py-3 text-slate-500">{formatAssetDateTime(row.assignedAt)}</td>
                      <td className="px-4 py-3">{row.isTemporary ? <StatusPill status="Temporary" /> : "Standard"}</td>
                      <td className="px-4 py-3">{asset && <AssetStatusBadge status={asset.status} />}</td>
                      <td className="px-4 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => onReturn(row.id)}
                          className="h-8 rounded-lg border px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98]"
                        >
                          Return
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:hidden">
            {active.map((row) => (
              <motion.div
                key={row.id}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90"
              >
                <button type="button" onClick={() => onOpen(row.assetId)} className="w-full text-left">
                  <p className="font-mono text-xs text-slate-500">{row.asset?.assetCode}</p>
                  <p className="mt-1 font-sans text-sm font-semibold">{row.asset?.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{row.user.fullName}</p>
                </button>
                <button
                  type="button"
                  onClick={() => onReturn(row.id)}
                  className="mt-3 h-8 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                >
                  Return
                </button>
              </motion.div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
