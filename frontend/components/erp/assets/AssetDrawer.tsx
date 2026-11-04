"use client";

import { motion } from "framer-motion";
import { Pencil, RotateCcw, Wrench, X } from "lucide-react";
import {
  AssetConditionBadge,
  AssetStatusBadge,
  RepairStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import { useAsset, useAssetAssignments, useAssetHistory } from "@/hooks/use-assets";
import {
  assetManagedByLabel,
  assignmentLabel,
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  partsList,
  REPAIR_TYPE_LABELS,
  specText,
  type Asset,
} from "@/lib/assets";

export function AssetDrawer({
  asset,
  onClose,
  onEdit,
  onAssign,
  onRepair,
  onLoanReplacement,
  onReturn,
}: {
  asset: Asset;
  onClose: () => void;
  onEdit: () => void;
  onAssign: () => void;
  onRepair: () => void;
  onLoanReplacement?: () => void;
  onReturn: (assignmentId: string) => void;
}) {
  const detailQuery = useAsset(asset.id);
  const historyQuery = useAssetHistory(asset.id);
  const assignmentsQuery = useAssetAssignments({ assetId: asset.id });
  const detail = detailQuery.data ?? asset;
  const assignee = currentAssignee(detail);
  const repairs = detail.repairs ?? [];
  const assignments = assignmentsQuery.data ?? detail.assignments ?? [];
  const movements = historyQuery.data ?? [];

  return (
    <>
      <motion.button
        type="button"
        aria-label="Close asset details"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-labelledby="asset-detail-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-xl flex-col border-l bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <p className="font-sans text-xs text-slate-500">{detail.assetCode}</p>
            <h2 id="asset-detail-title" className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {detail.name}
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <AssetStatusBadge status={detail.status} />
              <AssetConditionBadge condition={detail.condition} />
              <StatusPill status={detail.type} />
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section className="grid grid-cols-2 gap-3 text-sm">
            <Info label="Brand" value={detail.brand} />
            <Info label="Model" value={detail.model} />
            <Info label="Serial" value={detail.serialNumber} mono />
            <Info label="Purchased" value={formatAssetDate(detail.purchaseDate)} />
            <Info label="Managed by" value={assetManagedByLabel(detail.managedBy)} />
            <Info label="Assigned to" value={assignee ? assignmentLabel(assignee) : "Unassigned"} />
          </section>
          {specText(detail.specifications) && (
            <p className="font-sans text-xs text-slate-500">{specText(detail.specifications)}</p>
          )}
          {detail.notes && <p className="font-sans text-sm text-slate-600 dark:text-slate-300">{detail.notes}</p>}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98]"
            >
              <Pencil className="size-3.5" /> Edit
            </button>
            {detail.status === "AVAILABLE" && (
              <button
                type="button"
                onClick={onAssign}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
              >
                Assign
              </button>
            )}
            {assignee && !assignee.returnedAt && (
              <button
                type="button"
                onClick={() => onReturn(assignee.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98]"
              >
                <RotateCcw className="size-3.5" /> Return
              </button>
            )}
            {detail.status !== "RETIRED" && (
              <button
                type="button"
                onClick={onRepair}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98]"
              >
                <Wrench className="size-3.5" /> Record repair
              </button>
            )}
            {onLoanReplacement && (
              <button
                type="button"
                onClick={onLoanReplacement}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 hover:scale-[1.02] active:scale-[0.98] dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              >
                Loan replacement
              </button>
            )}
          </div>

          <section>
            <h3 className="mb-2 font-sans text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Assignment history
            </h3>
            {assignments.length === 0 ? (
              <p className="text-xs text-slate-500">No assignments yet.</p>
            ) : (
              <ul className="space-y-2">
                {assignments.map((row) => (
                  <li key={row.id} className="rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs dark:border-border dark:bg-card/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{assignmentLabel(row)}</p>
                      {row.isTemporary && <StatusPill status="Temporary" />}
                    </div>
                    <p className="mt-1 text-slate-500">
                      {formatAssetDateTime(row.assignedAt)}
                      {row.returnedAt ? ` → ${formatAssetDateTime(row.returnedAt)}` : " · current"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 font-sans text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Repair history
            </h3>
            {repairs.length === 0 ? (
              <p className="text-xs text-slate-500">No repairs recorded.</p>
            ) : (
              <ul className="space-y-2">
                {repairs.map((repair) => (
                  <li key={repair.id} className="rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs dark:border-border dark:bg-card/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{repair.faultDescription}</p>
                      <RepairStatusBadge status={repair.status} />
                    </div>
                    <p className="mt-1 text-slate-500">
                      {REPAIR_TYPE_LABELS[repair.repairType]}
                      {repair.linkedTicket ? ` · ${repair.linkedTicket.ticketNo}` : ""}
                    </p>
                    {partsList(repair.partsReplaced).length > 0 && (
                      <p className="mt-1 text-slate-500">
                        Parts: {partsList(repair.partsReplaced).map((part) => `${part.name} ×${part.quantity}`).join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 font-sans text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Activity
            </h3>
            {movements.length === 0 ? (
              <p className="text-xs text-slate-500">No movement history yet.</p>
            ) : (
              <ul className="space-y-2">
                {movements.slice(0, 12).map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-3 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">{row.description}</p>
                    <span className="shrink-0 text-slate-400">{formatAssetDateTime(row.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </motion.aside>
    </>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="font-sans text-[11px] text-slate-500">{label}</p>
      <p className={`mt-0.5 font-sans text-sm text-slate-800 dark:text-slate-100 ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </p>
    </div>
  );
}
