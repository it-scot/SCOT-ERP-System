"use client";

import { motion } from "framer-motion";
import { ChevronRight, Package, RotateCcw } from "lucide-react";
import { resolveAssetTypeIcon } from "@/components/erp/assets/asset-type-icon";
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { StaffAvatar } from "@/components/erp/staff/StaffAvatar";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerDarkHeader,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import {
  formatAssetDateTime,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

export type EmployeeAssignmentRow = {
  userId: string;
  fullName: string;
  employeeId: string | null;
  email: string | null;
  departmentName: string | null;
  profileImageUrl?: string | null;
  assignments: AssetAssignment[];
};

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
  const subtitleParts = [
    employee.departmentName ?? "No department",
    employee.employeeId ? `ID ${employee.employeeId}` : null,
  ].filter(Boolean);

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
        className="fixed inset-y-0 right-0 z-[75] flex h-dvh w-full max-w-md flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border sm:max-w-lg"
      >
        <DrawerDarkHeader
          eyebrow={noun}
          title={employee.fullName}
          subtitle={subtitleParts.join(" · ")}
          leading={
            <StaffAvatar
              name={employee.fullName}
              imageUrl={employee.profileImageUrl}
              size="md"
              className="shadow-sm ring-2 ring-white/25 bg-gradient-to-br from-[#071b3c] to-[#224c94] text-white dark:text-white"
            />
          }
          onClose={onClose}
          badges={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              <Package className="size-3" />
              {count} {noun} asset{count === 1 ? "" : "s"}
            </span>
          }
        />

        <div className="border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-border dark:bg-muted/30 sm:px-5">
          <button
            type="button"
            disabled={count === 0}
            onClick={onRecordReturn}
            className="btn-primary inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Record return
          </button>
        </div>

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <DrawerSection title="Assigned assets" icon={Package} delay={0.04}>
            {count === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-border">
                <Package className="mx-auto size-7 text-slate-300 dark:text-slate-600" />
                <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  No {noun} assets assigned
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {employee.assignments.map((row, index) => {
                  const asset = assets.find((item) => item.id === row.assetId);
                  const code = row.asset?.assetCode ?? asset?.assetCode ?? "—";
                  const name = row.asset?.name ?? asset?.name ?? "Asset";
                  const type = asset?.type ?? "—";
                  const Icon = resolveAssetTypeIcon(type);

                  return (
                    <motion.li
                      key={row.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 + Math.min(index * 0.04, 0.2) }}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenAsset(row.assetId)}
                        className={cn(
                          "flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-3 text-left shadow-sm transition-all hover:border-steel/30 hover:bg-muted/50 hover:scale-[1.01] active:scale-[0.99] cursor-pointer dark:border-border dark:bg-card/70",
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
                            <Icon className="size-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-slate-500">{code}</p>
                            <p className="mt-0.5 truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {name}
                            </p>
                            <p className="mt-1 font-sans text-xs text-slate-500">
                              {type} · Issued {formatAssetDateTime(row.assignedAt)}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {asset && <AssetStatusBadge status={asset.status} />}
                              {row.isTemporary && <StatusPill status="Temporary" />}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
                      </button>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </DrawerSection>
        </div>
      </motion.aside>
    </>
  );
}
