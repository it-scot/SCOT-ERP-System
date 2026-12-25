"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { WriteButton } from "@/components/erp/WriteButton";
import { DatePicker } from "@/components/ui/date-picker";
import type { RepairRecord } from "@/lib/assets";
import { modalSheetFooterClass } from "@/lib/modal-sheet";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export type ApplyScotSealValues = {
  sealNumber: string;
  sealAppliedDate: string;
  sealValidUntil?: string;
  sealNotes?: string;
};

export function ApplyScotSealDialog({
  open,
  repair,
  confirming,
  onSkip,
  onApply,
  onClose,
}: {
  open: boolean;
  repair: RepairRecord | null;
  confirming?: boolean;
  onSkip: () => void;
  onApply: (values: ApplyScotSealValues) => void;
  onClose: () => void;
}) {
  const [sealNumber, setSealNumber] = useState("");
  const [appliedDate, setAppliedDate] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    setSealNumber("");
    setAppliedDate(today);
    setValidUntil("");
    setNotes("");
  }, [open, repair?.id]);

  const submit = () => {
    if (!sealNumber.trim()) {
      toast.error("Enter a SCOT seal number");
      return;
    }
    if (!appliedDate) {
      toast.error("Applied date is required");
      return;
    }
    if (validUntil && validUntil < appliedDate) {
      toast.error("Valid-until must be on or after the applied date");
      return;
    }
    onApply({
      sealNumber: sealNumber.trim(),
      sealAppliedDate: appliedDate,
      sealValidUntil: validUntil || undefined,
      sealNotes: notes.trim() || undefined,
    });
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && repair && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="apply-seal-title"
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl dark:border-border"
            onClick={(event) => event.stopPropagation()}
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3 sm:px-5 sm:py-4 dark:border-border">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 shrink-0 text-steel dark:text-gold" />
                  <h2
                    id="apply-seal-title"
                    className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    Apply SCOT warranty seal?
                  </h2>
                </div>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  Completing repair on {repair.asset?.assetCode ?? "asset"}. Previous seals stay in
                  history and become inactive.
                </p>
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

            <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Seal number</span>
                <input
                  value={sealNumber}
                  onChange={(event) => setSealNumber(event.target.value.toUpperCase())}
                  placeholder="e.g. 001, 002, 003, etc."
                  className={`${field} font-mono`}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Applied date</span>
                  <DatePicker value={appliedDate} onChange={setAppliedDate} className={field} />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">
                    Valid until <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <DatePicker value={validUntil} onChange={setValidUntil} className={field} />
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>

            <div className={cn(modalSheetFooterClass, "bg-muted/40")}>
              <button
                type="button"
                disabled={confirming}
                onClick={onSkip}
                className="btn-outline px-3 text-sm cursor-pointer disabled:opacity-60"
              >
                Complete without seal
              </button>
              <WriteButton
                type="button"
                pending={confirming}
                onClick={() => submit()}
                className="btn-primary px-3 text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {confirming ? "Saving…" : "Apply seal & complete"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
