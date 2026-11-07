"use client";

import { motion } from "framer-motion";
import {
  AirVent,
  Archive,
  Armchair,
  ChevronRight,
  Cpu,
  Keyboard,
  Laptop,
  Monitor,
  Mouse,
  Package,
  Printer,
  RotateCcw,
  Sofa,
  Table2,
  X,
  type LucideIcon,
} from "lucide-react";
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

const TYPE_ICONS: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /laptop|notebook/i, icon: Laptop },
  { match: /desktop|pc|tower/i, icon: Cpu },
  { match: /monitor|display|screen/i, icon: Monitor },
  { match: /keyboard/i, icon: Keyboard },
  { match: /mouse/i, icon: Mouse },
  { match: /printer|toner|scanner/i, icon: Printer },
  { match: /desk|table/i, icon: Table2 },
  { match: /chair|aeron/i, icon: Armchair },
  { match: /sofa|couch/i, icon: Sofa },
  { match: /cabinet|drawer|filing/i, icon: Archive },
  { match: /air.?condition|ac\b|split/i, icon: AirVent },
];

function assetTypeIcon(type?: string | null): LucideIcon {
  if (!type) return Package;
  return TYPE_ICONS.find((row) => row.match.test(type))?.icon ?? Package;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function EmployeeAssetsDrawer({
  employee,
  assets,
  scope,
  onClose,
  onOpenAsset,
  onRecordReturn,
}: {
  employee: EmployeeAssignmentRow;
  assets: Asset[];
  scope: AssetCategory;
  onClose: () => void;
  onOpenAsset: (assetId: string) => void;
  onRecordReturn: () => void;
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
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#071b3c] to-[#224c94] text-sm font-bold text-white shadow-sm">
              {initials(employee.fullName)}
            </span>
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

        <div className="border-b border-slate-200/80 px-5 py-3 dark:border-border">
          <button
            type="button"
            disabled={count === 0}
            onClick={onRecordReturn}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" />
            Record return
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
            employee.assignments.map((row, index) => {
              const asset = assets.find((item) => item.id === row.assetId);
              const code = row.asset?.assetCode ?? asset?.assetCode ?? "—";
              const name = row.asset?.name ?? asset?.name ?? "Asset";
              const type = asset?.type ?? "—";
              const Icon = assetTypeIcon(type);

              return (
                <motion.button
                  key={row.id}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.05, 0.25) }}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => onOpenAsset(row.assetId)}
                  className="flex w-full items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-colors hover:border-steel/30 hover:bg-muted/50 dark:border-border dark:bg-card/90"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
                      <Icon className="size-4" />
                    </span>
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
                  </div>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
                </motion.button>
              );
            })
          )}
        </div>
      </motion.aside>
    </>
  );
}
