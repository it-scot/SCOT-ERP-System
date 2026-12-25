"use client";

import { useRef } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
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
import { AssetWarrantyPanels } from "@/components/erp/assets/AssetWarrantyPanels";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import { useAsset } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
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
  stacked = false,
}: {
  asset: Asset | null;
  onClose: () => void;
  /** Set true when opened on top of another drawer (e.g. StaffProfileDrawer). */
  stacked?: boolean;
}) {
  const cached = useRef<Asset | null>(asset);
  if (asset) cached.current = asset;
  const display = asset ?? cached.current;
  const actor = useDashboardActor();
  const open = Boolean(asset);
  const isExternalFallback = Boolean(display?.id?.startsWith("scot-assets_"));
  useAutoReadNotifications(
    actor.user?.id ?? null,
    open && display && !isExternalFallback ? { assetId: display.id } : null,
  );
  const detailQuery = useAsset(
    display && !isExternalFallback ? display.id : null,
  );
  const detail = detailQuery.data ?? display;
  if (!display || !detail) return null;
  const assignee = currentAssignee(detail);
  const temporary = Boolean(assignee && !assignee.returnedAt && assignee.isTemporary);
  const specs = specEntries(detail.specifications);
  const TypeIcon = resolveAssetTypeIcon(detail.type);

  return (
    <ViewDrawerChrome
      open={open}
      onClose={onClose}
      labelledBy="my-asset-title"
      backdropClassName={stacked ? "z-[80]" : undefined}
      panelClassName={stacked ? "z-[85] max-w-md sm:max-w-lg" : "max-w-md sm:max-w-lg"}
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
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              Temporary loan. Return this when your original asset comes back from repair.
            </p>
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

          <AssetWarrantyPanels asset={detail} showHistory baseDelay={0.09} />

          {detail.notes && (
            <DrawerSection title="Notes" icon={NotebookPen} delay={0.12}>
              <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {detail.notes}
              </p>
            </DrawerSection>
          )}
        </div>
    </ViewDrawerChrome>
  );
}
