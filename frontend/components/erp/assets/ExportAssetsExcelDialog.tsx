"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileSpreadsheet, Loader2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { downloadAssetsExcel } from "@/lib/asset-excel";
import {
  fetchAssetsExport,
  type Asset,
  type AssetCategory,
} from "@/lib/assets";

export function ExportAssetsExcelDialog({
  open,
  scope,
  assets,
  initialType = "ALL",
  onClose,
}: {
  open: boolean;
  scope: AssetCategory;
  assets: Asset[];
  initialType?: string;
  onClose: () => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const [pickedType, setPickedType] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const selectedType = pickedType ?? (initialType || "ALL");

  const handleClose = () => {
    setPickedType(null);
    onClose();
  };

  const typeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of assets) {
      const key = asset.type?.trim() || "Other";
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [assets]);

  const previewCounts = useMemo(() => {
    const filtered =
      selectedType === "ALL"
        ? assets
        : assets.filter(
            (a) => a.type.trim().toLowerCase() === selectedType.trim().toLowerCase(),
          );
    const out = {
      total: filtered.length,
      assigned: 0,
      available: 0,
      underRepair: 0,
      damaged: 0,
      retired: 0,
    };
    for (const a of filtered) {
      if (a.status === "RETIRED") out.retired += 1;
      else if (a.status === "UNDER_REPAIR") out.underRepair += 1;
      else if (a.condition === "DAMAGED") {
        out.damaged += 1;
        if (a.status === "ASSIGNED") out.assigned += 1;
      } else if (a.status === "ASSIGNED") out.assigned += 1;
      else out.available += 1;
    }
    return out;
  }, [assets, selectedType]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const payload = await fetchAssetsExport({
        category: scope,
        type: selectedType,
      });
      if (payload.rows.length === 0) {
        toast.error("No assets found for the selected type");
        return;
      }
      await downloadAssetsExcel(payload);
      toast.success(
        `Exported ${payload.rows.length} ${noun} asset${payload.rows.length === 1 ? "" : "s"} to Excel`,
      );
      handleClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not export assets to Excel",
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-labelledby="export-assets-excel-title"
              initial={{ scale: 0.98, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.98, y: 16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl dark:border-border"
            >
              <MobileSheetHandle />
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-border">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <FileSpreadsheet className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2
                      id="export-assets-excel-title"
                      className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100"
                    >
                      Export {noun} Assets (Excel)
                    </h2>
                    <p className="mt-0.5 font-sans text-xs text-slate-500">
                      Sorted by Employee No ascending with all states, seal numbers, and full history.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted cursor-pointer"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Select Asset Type
                  </span>
                  <select
                    value={selectedType}
                    onChange={(e) => setPickedType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="ALL">
                      All {noun} Asset Types ({assets.length})
                    </option>
                    {typeCounts.map(([typeName, count]) => (
                      <option key={typeName} value={typeName}>
                        {typeName} ({count})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Included states ({previewCounts.total} total)
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    <StatPill label="Assigned" value={previewCounts.assigned} tone="blue" />
                    <StatPill label="Available" value={previewCounts.available} tone="emerald" />
                    <StatPill label="Under Repair" value={previewCounts.underRepair} tone="amber" />
                    <StatPill label="Damaged" value={previewCounts.damaged} tone="rose" />
                    <StatPill label="Retired" value={previewCounts.retired} tone="slate" />
                  </div>
                </div>

                <p className="font-sans text-[11px] leading-relaxed text-slate-500">
                  Columns: <span className="font-medium text-slate-700 dark:text-slate-300">Employee No (Ascending), Employee Name, Department, Asset Type, Asset Code, Asset Name, Serial Number, Status, Condition, Seal No, History</span> — plus a Summary tab.
                </p>
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 dark:border-border [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={downloading}
                  className="btn-outline h-9 rounded-lg px-4 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={downloading || previewCounts.total === 0}
                  onClick={() => void handleDownload()}
                  className="btn-primary inline-flex h-9 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {downloading ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Generating Excel…
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="size-3.5" />
                      Download Excel (.xlsx)
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}

function StatPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "blue" | "emerald" | "amber" | "rose" | "slate";
}) {
  const styles = {
    blue: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
    amber: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
    rose: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
    slate: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700",
  }[tone];

  return (
    <div className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${styles}`}>
      <span className="truncate font-medium">{label}</span>
      <span className="ml-2 font-bold tabular-nums">{value}</span>
    </div>
  );
}
