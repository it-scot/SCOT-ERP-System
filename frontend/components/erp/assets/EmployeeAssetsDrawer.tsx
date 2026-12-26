"use client";

import { motion } from "framer-motion";
import { useMemo, useRef } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import {
  ChevronRight,
  FileCheck2,
  FileText,
  Package,
  Printer,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSettings } from "@/hooks/use-settings";
import { downloadAssetDocumentPdf } from "@/lib/asset-document-pdf";
import { formatStaffCardName } from "@/lib/users";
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
  onHandover,
  onClearance,
}: {
  employee: EmployeeAssignmentRow | null;
  assets: Asset[];
  scope: AssetCategory;
  onClose: () => void;
  onOpenAsset: (assetId: string) => void;
  onRecordReturn: () => void;
  onHandover: () => void;
  onClearance: () => void;
}) {
  const actor = useDashboardActor();
  const settingsQuery = useSettings();
  const assetById = useMemo(
    () => new Map(assets.map((item) => [item.id, item])),
    [assets],
  );
  const cached = useRef<EmployeeAssignmentRow | null>(employee);
  if (employee) cached.current = employee;
  const display = employee ?? cached.current;
  const open = Boolean(employee);
  if (!display) return null;
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const count = display.assignments.length;
  const subtitleParts = [
    display.departmentName ?? "No department",
    display.employeeId ? `ID ${display.employeeId}` : null,
  ].filter(Boolean);

  const handlePrintCurrentAssignments = async () => {
    if (count === 0) return;
    const todayStamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const docNo = `${scope === "IT" ? "IT" : "ADM"}-CURR-${display.employeeId || "EMP"}-${todayStamp}`;
    try {
      await downloadAssetDocumentPdf({
        kind: "CURRENT_ASSIGNMENT",
        documentNo: docNo,
        logoUrl: settingsQuery.data?.campusLogoUrl,
        employee: {
          fullName: display.fullName,
          employeeId: display.employeeId,
          email: display.email,
          departmentName: display.departmentName,
        },
        issuedByName: actor.user
          ? formatStaffCardName(actor.user)
          : scope === "IT"
            ? "Digital Infrastructure"
            : "Admin & Logistics",
        assets: display.assignments.map((row) => {
          const asset = assetById.get(row.assetId);
          const activeSeal = asset?.scotSeals?.find((s) => s.isActive);
          return {
            assetCode: row.asset?.assetCode ?? asset?.assetCode ?? "—",
            name: row.asset?.name ?? asset?.name ?? "Asset",
            type: asset?.type ?? "—",
            brand: asset?.brand ?? null,
            model: asset?.model ?? null,
            serialNumber: asset?.serialNumber ?? "N/A",
            sealNo: activeSeal?.sealNumber ?? null,
            condition: asset?.condition ?? "GOOD",
            assignedAt: row.assignedAt,
            isTemporary: row.isTemporary,
          };
        }),
        categoryLabel: noun,
      });
      toast.success("Current assignment statement downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate PDF");
    }
  };

  return (
    <ViewDrawerChrome
      open={open}
      onClose={onClose}
      labelledBy="employee-assets-title"
      panelClassName="max-w-md sm:max-w-lg"
    >
        <DrawerDarkHeader
          eyebrow={noun}
          title={display.fullName}
          subtitle={subtitleParts.join(" · ")}
          leading={
            <StaffAvatar
              name={display.fullName}
              imageUrl={display.profileImageUrl}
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
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={count === 0}
              onClick={onRecordReturn}
              className="btn-outline inline-flex h-9 min-w-[7.5rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              Record return
            </button>
            <button
              type="button"
              onClick={onHandover}
              className="btn-outline inline-flex h-9 min-w-[7.5rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <FileText className="size-3.5" />
              Handover
            </button>
            <button
              type="button"
              disabled={count === 0}
              onClick={onClearance}
              className="btn-outline inline-flex h-9 min-w-[7.5rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <FileCheck2 className="size-3.5" />
              Clearance
            </button>
            <button
              type="button"
              disabled={count === 0}
              onClick={() => void handlePrintCurrentAssignments()}
              className="btn-primary inline-flex h-9 min-w-[10rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="size-3.5" />
              Print Current List
            </button>
          </div>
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
                {display.assignments.map((row, index) => {
                  const asset = assetById.get(row.assetId);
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
    </ViewDrawerChrome>
  );
}
