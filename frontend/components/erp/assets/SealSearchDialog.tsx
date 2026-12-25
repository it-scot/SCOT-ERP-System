"use client";

import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Shield, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  fetchAssetBySeal,
  formatAssetDate,
  manufacturerWarrantyStatus,
  warrantyDaysRemaining,
  type SealLookupResult,
} from "@/lib/assets";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function SealSearchDialog({
  open,
  onClose,
  onOpenAsset,
}: {
  open: boolean;
  onClose: () => void;
  onOpenAsset: (assetId: string) => void;
}) {
  const [sealNumber, setSealNumber] = useState("");
  const [result, setResult] = useState<SealLookupResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setSealNumber("");
    setResult(null);
  }, [open]);

  const lookup = useMutation({
    mutationFn: (value: string) => fetchAssetBySeal(value),
    onSuccess: (data) => setResult(data),
    onError: (error) => {
      setResult(null);
      toast.error(error instanceof Error ? error.message : "Seal not found");
    },
  });

  const submit = () => {
    if (!sealNumber.trim()) {
      toast.error("Enter a SCOT seal number");
      return;
    }
    lookup.mutate(sealNumber.trim());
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
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="seal-search-title"
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl dark:border-border"
            onClick={(event) => event.stopPropagation()}
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3 sm:px-5 sm:py-4 dark:border-border">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="size-4 text-steel dark:text-gold" />
                  <h2
                    id="seal-search-title"
                    className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    SCOT seal search
                  </h2>
                </div>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  Look up an asset by its SCOT warranty seal number.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="flex gap-2">
                <input
                  value={sealNumber}
                  onChange={(event) => setSealNumber(event.target.value.toUpperCase())}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submit();
                  }}
                  placeholder="Seal number"
                  className={`${field} font-mono`}
                />
                <button
                  type="button"
                  disabled={lookup.isPending}
                  onClick={submit}
                  className="btn-primary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  <Search className="size-3.5" />
                  Search
                </button>
              </div>

              {result && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-border dark:bg-muted/20">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-slate-500">{result.asset.assetCode}</p>
                      <p className="mt-0.5 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {result.asset.name}
                      </p>
                      <p className="mt-1 font-sans text-xs text-slate-500">
                        Seal {result.seal.sealNumber}
                        {result.seal.isActive ? " · Active" : " · Inactive"} · Valid until{" "}
                        {formatAssetDate(result.seal.validUntil)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(() => {
                        const status = manufacturerWarrantyStatus(result.asset);
                        const days = warrantyDaysRemaining(result.asset.warrantyEndDate);
                        if (status === "NONE") return <StatusPill status="No warranty" />;
                        if (status === "EXPIRED") return <StatusPill status="Warranty expired" />;
                        return (
                          <StatusPill
                            status={
                              days != null && days <= 30
                                ? `Warranty · ${days}d left`
                                : "Warranty active"
                            }
                          />
                        );
                      })()}
                    </div>
                  </div>
                  {(result.asset.invoiceNumber || result.asset.invoiceVendor) && (
                    <p className="mt-2 font-sans text-xs text-slate-500">
                      Invoice {result.asset.invoiceNumber ?? "—"}
                      {result.asset.invoiceVendor ? ` · ${result.asset.invoiceVendor}` : ""}
                      {result.asset.invoicePhysicalLocation
                        ? ` · ${result.asset.invoicePhysicalLocation}`
                        : ""}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAsset(result.asset.id);
                      onClose();
                    }}
                    className="btn-outline mt-3 h-8 rounded-lg px-3 text-xs font-medium cursor-pointer"
                  >
                    Open asset detail
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
