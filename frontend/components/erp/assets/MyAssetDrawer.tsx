"use client";

import { motion } from "framer-motion";
import {
  Calendar,
  CalendarClock,
  CircleDot,
  Cpu,
  FileText,
  Hash,
  ListChecks,
  NotebookPen,
  Package,
  ShieldCheck,
  Tag,
} from "lucide-react";
import {
  resolveAssetTypeIcon,
  resolveSpecIcon,
} from "@/components/erp/assets/asset-type-icon";
import {
  AssetConditionBadge,
  AssetStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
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
  const TypeIcon = resolveAssetTypeIcon(detail.type);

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
        className="fixed inset-y-0 right-0 z-[75] flex h-dvh w-full max-w-md flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border sm:max-w-lg"
      >
        <DrawerDarkHeader
          eyebrow={detail.assetCode}
          title={detail.name}
          subtitle={detail.type}
          icon={TypeIcon}
          onClose={onClose}
          badges={
            <>
              <AssetStatusBadge status={detail.status} />
              <AssetConditionBadge condition={detail.condition} />
              <StatusPill status={detail.category === "IT" ? "IT" : "Non-IT"} />
              {temporary && <StatusPill status="Temporary" />}
            </>
          }
        />

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {temporary && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Temporary loan. Return this when your original asset comes back from repair.
            </motion.p>
          )}

          <DrawerSection title="Details" icon={ListChecks} delay={0.04}>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <DrawerMetaRow icon={Tag} label="Type" value={detail.type || "—"} />
              <DrawerMetaRow icon={Package} label="Brand" value={detail.brand || "—"} />
              <DrawerMetaRow icon={Cpu} label="Model" value={detail.model || "—"} />
              <DrawerMetaRow
                icon={Hash}
                label="Serial"
                value={detail.serialNumber || "—"}
              />
              <DrawerMetaRow
                icon={CalendarClock}
                label="Assigned"
                value={formatAssetDateTime(assignee?.assignedAt)}
              />
              <DrawerMetaRow
                icon={Calendar}
                label="Purchased"
                value={formatAssetDate(detail.purchaseDate)}
              />
              <DrawerMetaRow
                icon={ShieldCheck}
                label="Condition"
                value={ASSET_CONDITION_LABELS[detail.condition]}
              />
              <DrawerMetaRow
                icon={CircleDot}
                label="Status"
                value={ASSET_STATUS_LABELS[detail.status]}
              />
            </div>
          </DrawerSection>

          {specs.length > 0 && (
            <DrawerSection title="Specifications" icon={FileText} delay={0.08}>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {specs.map((row) => (
                  <DrawerMetaRow
                    key={row.key}
                    icon={resolveSpecIcon(row.iconKey)}
                    label={row.label}
                    value={row.value}
                  />
                ))}
              </div>
            </DrawerSection>
          )}

          {detail.notes && (
            <DrawerSection title="Notes" icon={NotebookPen} delay={0.12}>
              <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {detail.notes}
              </p>
            </DrawerSection>
          )}
        </div>
      </motion.aside>
    </>
  );
}
