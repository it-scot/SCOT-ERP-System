"use client";

import { motion } from "framer-motion";
import { ChevronRight, Package, X } from "lucide-react";
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  formatAssetDateTime,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
} from "@/lib/assets";

export type EmployeeAssignmentRow = {
  userId: string;
  fullName: string;
  employeeId: string | null;
  email: string | null;
  departmentName: string | null;
  assignments: AssetAssignment[];
};

export function EmployeeAssetsDrawer({
  employee,
  assets,
  scope,
  returningId,
  onClose,
  onOpenAsset,
  onReturn,
}: {
  employee: EmployeeAssignmentRow;
  assets: Asset[];
  scope: AssetCategory;
  returningId: string | null;
  onClose: () => void;
  onOpenAsset: (assetId: string) => void;
  onReturn: (assignmentId: string) => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const count = employee.assignments.length;

  return (
    <>
      <motion.button
        type="button"
        aria-label="Close employee assets"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-labelledby="employee-assets-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-lg flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-border">
          <div className="min-w-0">
            <p className="font-sans text-xs text-slate-500">
              {employee.departmentName ?? "No department"}
              {employee.employeeId ? ` · ID ${employee.employeeId}` : ""}
            </p>
            <h2
              id="employee-assets-title"
              className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              {employee.fullName}
            </h2>
            <p className="mt-1 font-sans text-xs text-slate-500">
              {count} {noun} asset{count === 1 ? "" : "s"} assigned
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
          {count === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-14 text-center dark:border-border dark:bg-card/70">
              <Package className="mx-auto size-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                No {noun} assets assigned
              </p>
            </div>
          ) : (
            employee.assignments.map((row) => {
              const asset = assets.find((item) => item.id === row.assetId);
              const code = row.asset?.assetCode ?? asset?.assetCode ?? "—";
              const name = row.asset?.name ?? asset?.name ?? "Asset";
              const type = asset?.type ?? "—";
              const busy = returningId === row.id;

              return (
                <div
                  key={row.id}
                  className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAsset(row.assetId)}
                    className="flex w-full items-start justify-between gap-3 text-left hover:opacity-90"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-slate-500">{code}</p>
                      <p className="mt-1 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {name}
                      </p>
                      <p className="mt-1 font-sans text-xs text-slate-500">
                        {type} · Issued {formatAssetDateTime(row.assignedAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {asset && <AssetStatusBadge status={asset.status} />}
                        {row.isTemporary && <StatusPill status="Temporary" />}
                      </div>
                    </div>
                    <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReturn(row.id)}
                    className="mt-3 h-8 w-full rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium text-slate-700 hover:bg-muted hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:border-border dark:text-slate-200"
                  >
                    {busy ? "Returning…" : "Return asset"}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </motion.aside>
    </>
  );
}
