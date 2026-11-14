"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { AssetTypeIcon } from "@/components/erp/assets/asset-type-icon";
import {
  AssetConditionBadge,
  AssetStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import { useAsset } from "@/hooks/use-assets";
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  specEntries,
  type Asset,
} from "@/lib/assets";

export function MyAssetDrawer({
  asset,
  onClose,
}: {
  asset: Asset;
  onClose: () => void;
}) {
  const detailQuery = useAsset(asset.id);
  const detail = detailQuery.data ?? asset;
  const assignee = currentAssignee(detail);
  const temporary = Boolean(assignee && !assignee.returnedAt && assignee.isTemporary);
  const specs = specEntries(detail.specifications);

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
        aria-labelledby="my-asset-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-lg flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-border">
          <div className="flex min-w-0 items-start gap-3">
            <AssetTypeIcon type={detail.type} className="size-12" iconClassName="size-6" />
            <div className="min-w-0">
              <p className="font-mono text-xs text-slate-500">{detail.assetCode}</p>
              <h2
                id="my-asset-title"
                className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {detail.name}
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                <AssetStatusBadge status={detail.status} />
                <AssetConditionBadge condition={detail.condition} />
                <StatusPill status={detail.category === "IT" ? "IT" : "Non-IT"} />
                {temporary && <StatusPill status="Temporary" />}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted cursor-pointer"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {temporary && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              Temporary loan. Return this when your original asset comes back from repair.
            </p>
          )}

          <section>
            <h3 className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Details
            </h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info label="Type" value={detail.type} />
              <Info label="Brand" value={detail.brand} />
              <Info label="Model" value={detail.model} />
              <Info label="Serial" value={detail.serialNumber} mono />
              <Info label="Assigned" value={formatAssetDateTime(assignee?.assignedAt)} />
              <Info label="Purchased" value={formatAssetDate(detail.purchaseDate)} />
              <Info label="Condition" value={ASSET_CONDITION_LABELS[detail.condition]} />
              <Info label="Status" value={ASSET_STATUS_LABELS[detail.status]} />
            </div>
          </section>

          {specs.length > 0 && (
            <section>
              <h3 className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Specifications
              </h3>
              <ul className="space-y-2">
                {specs.map((row) => (
                  <li
                    key={row.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-border dark:bg-muted/20"
                  >
                    <span className="font-sans text-xs text-slate-500">
                      <span aria-hidden>{row.emoji} </span>
                      {row.label}
                    </span>
                    <span className="text-right font-sans text-xs font-medium text-slate-800 dark:text-slate-100">
                      {row.value}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {detail.notes && (
            <section>
              <h3 className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Notes
              </h3>
              <p className="font-sans text-sm text-slate-600 dark:text-slate-300">{detail.notes}</p>
            </section>
          )}
        </div>
      </motion.aside>
    </>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 dark:border-border dark:bg-muted/20">
      <p className="font-sans text-[11px] text-slate-500">{label}</p>
      <p
        className={`mt-0.5 font-sans text-sm text-slate-800 dark:text-slate-100 ${mono ? "font-mono text-xs" : ""}`}
      >
        {value || "—"}
      </p>
    </div>
  );
}
