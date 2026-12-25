"use client";

import { motion } from "framer-motion";
import { RepairStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { WriteButton } from "@/components/erp/WriteButton";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  partsList,
  REPAIR_STATUS_LABELS,
  REPAIR_TYPE_LABELS,
  type Asset,
  type AssetCategory,
  type RepairRecord,
  type RepairStatus,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";

const NEXT: Partial<Record<RepairStatus, RepairStatus>> = {
  PENDING: "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

export function AssetRepairsPanel({
  repairs,
  assets,
  loading,
  error,
  updatingId,
  onOpen,
  onCreate,
  onStatus,
  onLoanReplacement,
  scope,
}: {
  repairs: RepairRecord[];
  assets: Asset[];
  loading: boolean;
  error: boolean;
  updatingId?: string | null;
  onOpen: (assetId: string) => void;
  onCreate: () => void;
  onStatus: (repair: RepairRecord, status: RepairStatus) => void;
  onLoanReplacement?: (repair: RepairRecord) => void;
  scope: AssetCategory;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const scopedRepairs = repairs.filter((row) => {
    const asset = assets.find((item) => item.id === row.assetId);
    return (row.asset?.category ?? asset?.category) === scope;
  });

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">Could not load repairs</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs text-slate-500">{scopedRepairs.length} {noun} repair record{scopedRepairs.length === 1 ? "" : "s"}</p>
        <button
          type="button"
          onClick={onCreate}
          className="btn-primary inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Record repair
        </button>
      </div>

      {scopedRepairs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">No {noun} repairs yet</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {scopedRepairs.map((repair) => {
            const next = NEXT[repair.status];
            const parts = partsList(repair.partsReplaced);
            return (
              <motion.article
                key={repair.id}
                layout
                role="button"
                tabIndex={0}
                onClick={() => onOpen(repair.assetId)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpen(repair.assetId);
                  }
                }}
                className="cursor-pointer rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-all duration-300 hover:border-steel/30 hover:bg-muted/40 hover:shadow-md dark:border-border dark:bg-card/90 dark:hover:border-primary/30 dark:hover:bg-muted/30"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-slate-500">{repair.asset?.assetCode}</p>
                    <h3 className="mt-1 break-words font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {repair.faultDescription}
                    </h3>
                    <p className="mt-1 font-sans text-xs text-slate-500">
                      {repair.asset?.name} · reported by {formatStaffCardName(repair.reportedBy)}
                      {repair.linkedTicket ? ` · ${repair.linkedTicket.ticketNo}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={REPAIR_TYPE_LABELS[repair.repairType]} />
                    <RepairStatusBadge status={repair.status} />
                  </div>
                </div>
                {parts.length > 0 && (
                  <p className="mt-2 font-sans text-xs text-slate-500">
                    Parts: {parts.map((part) => `${part.name} ×${part.quantity}`).join(", ")}
                  </p>
                )}
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  {next && (
                    <WriteButton
                      type="button"
                      pending={updatingId === repair.id}
                      onClick={() => onStatus(repair, next)}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Mark {REPAIR_STATUS_LABELS[next]}
                    </WriteButton>
                  )}
                  {repair.status === "IN_PROGRESS" && (
                    <WriteButton
                      type="button"
                      pending={updatingId === repair.id}
                      onClick={() => onStatus(repair, "CANNOT_REPAIR")}
                      className="btn-outline h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-60 cursor-pointer"
                    >
                      Cannot repair
                    </WriteButton>
                  )}
                  {onLoanReplacement && (repair.status === "PENDING" || repair.status === "IN_PROGRESS") && (
                    <button
                      type="button"
                      onClick={() => onLoanReplacement(repair)}
                      className="h-8 cursor-pointer rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 hover:scale-[1.02] active:scale-[0.98] dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      Loan replacement
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
