"use client";

import {
  Calendar,
  FileText,
  MapPin,
  Shield,
  ShieldCheck,
  Store,
} from "lucide-react";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import {
  formatAssetDate,
  manufacturerWarrantyStatus,
  warrantyDaysRemaining,
  type Asset,
  type ScotWarrantySeal,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

function warrantyStatusLabel(asset: Asset) {
  const status = manufacturerWarrantyStatus(asset);
  if (status === "NONE") return "None";
  if (status === "EXPIRED") return "Expired";
  const days = warrantyDaysRemaining(asset.warrantyEndDate);
  if (days == null) return "Active";
  if (days === 0) return "Active · expires today";
  if (days < 0) return "Expired";
  return `Active · ${days} day${days === 1 ? "" : "s"} left`;
}

function warrantyPillStatus(asset: Asset) {
  const status = manufacturerWarrantyStatus(asset);
  if (status === "NONE") return "No warranty";
  if (status === "EXPIRED") return "Warranty expired";
  const days = warrantyDaysRemaining(asset.warrantyEndDate);
  if (days != null && days <= 30) return `Warranty · ${days}d left`;
  return "Warranty active";
}

export function AssetWarrantyPanels({
  asset,
  showHistory = true,
  baseDelay = 0.09,
}: {
  asset: Asset;
  showHistory?: boolean;
  baseDelay?: number;
}) {
  const seals = [...(asset.scotSeals ?? [])].sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    return b.appliedDate.localeCompare(a.appliedDate);
  });
  const activeSeal = seals.find((seal) => seal.isActive) ?? null;

  return (
    <>
      <DrawerSection title="Manufacturer warranty" icon={ShieldCheck} delay={baseDelay}>
        <div className="mb-3">
          <StatusPill status={warrantyPillStatus(asset)} />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <DrawerMetaRow
            icon={Shield}
            label="Status"
            value={warrantyStatusLabel(asset)}
          />
          <DrawerMetaRow
            icon={Store}
            label="Vendor"
            value={asset.warrantyVendor || "—"}
          />
          <DrawerMetaRow
            icon={Calendar}
            label="Start"
            value={formatAssetDate(asset.warrantyStartDate)}
          />
          <DrawerMetaRow
            icon={Calendar}
            label="End"
            value={formatAssetDate(asset.warrantyEndDate)}
          />
        </div>
        {asset.warrantyNotes && (
          <p className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {asset.warrantyNotes}
          </p>
        )}
      </DrawerSection>

      <DrawerSection title="Invoice details" icon={FileText} delay={baseDelay + 0.02}>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <DrawerMetaRow
            icon={FileText}
            label="Invoice #"
            value={asset.invoiceNumber || "—"}
          />
          <DrawerMetaRow
            icon={Store}
            label="Vendor"
            value={asset.invoiceVendor || "—"}
          />
          <DrawerMetaRow
            icon={MapPin}
            label="Physical location"
            value={asset.invoicePhysicalLocation || "—"}
          />
        </div>
      </DrawerSection>

      <DrawerSection title="SCOT warranty seal" icon={Shield} delay={baseDelay + 0.04}>
        {activeSeal ? (
          <SealCard seal={activeSeal} highlight />
        ) : (
          <p className="font-sans text-sm text-slate-500">No active SCOT seal.</p>
        )}
        {showHistory && seals.some((seal) => !seal.isActive) && (
          <div className="mt-4 space-y-2">
            <p className="font-sans text-xs font-medium uppercase tracking-wide text-slate-500">
              Seal history
            </p>
            {seals
              .filter((seal) => !seal.isActive)
              .map((seal) => (
                <SealCard key={seal.id} seal={seal} />
              ))}
          </div>
        )}
      </DrawerSection>
    </>
  );
}

function SealCard({
  seal,
  highlight = false,
}: {
  seal: ScotWarrantySeal;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2.5",
        highlight
          ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30"
          : "border-slate-200/80 bg-slate-50/60 dark:border-border dark:bg-muted/20",
        !seal.isActive && !highlight && "opacity-80",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
          {seal.sealNumber}
        </p>
        <StatusPill status={seal.isActive ? "Active seal" : "Inactive"} />
      </div>
      <p className="mt-1 font-sans text-xs text-slate-500">
        Applied {formatAssetDate(seal.appliedDate)} · Valid until{" "}
        {formatAssetDate(seal.validUntil)}
        {seal.appliedBy ? ` · ${formatStaffCardName(seal.appliedBy)}` : ""}
      </p>
      {seal.notes && (
        <p className="mt-1 font-sans text-xs text-slate-600 dark:text-slate-300">
          {seal.notes}
        </p>
      )}
    </div>
  );
}
