"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import {
  AssetConditionBadge,
  AssetStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import { useAsset } from "@/hooks/use-assets";
import {
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  specText,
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
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-lg flex-col border-l bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <p className="font-sans text-xs text-slate-500">{detail.assetCode}</p>
            <h2 id="my-asset-title" className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {detail.name}
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <AssetStatusBadge status={detail.status} />
              <AssetConditionBadge condition={detail.condition} />
              <StatusPill status={detail.category === "IT" ? "IT" : "Non-IT"} />
              {temporary && <StatusPill status="Temporary" />}
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {temporary && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              Temporary loan. Return this when your original asset comes back from repair.
            </p>
          )}
          <section className="grid grid-cols-2 gap-3 text-sm">
            <Info label="Type" value={detail.type} />
            <Info label="Brand" value={detail.brand} />
            <Info label="Model" value={detail.model} />
            <Info label="Serial" value={detail.serialNumber} mono />
            <Info label="Assigned" value={formatAssetDateTime(assignee?.assignedAt)} />
            <Info label="Purchased" value={formatAssetDate(detail.purchaseDate)} />
          </section>
          {specText(detail.specifications) && (
            <p className="font-sans text-xs text-slate-500">{specText(detail.specifications)}</p>
          )}
          {detail.notes && <p className="font-sans text-sm text-slate-600 dark:text-slate-300">{detail.notes}</p>}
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
