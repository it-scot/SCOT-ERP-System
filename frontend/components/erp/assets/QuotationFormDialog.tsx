"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAddQuotation } from "@/hooks/use-assets";
import type { ProcurementRequest } from "@/lib/assets";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function QuotationFormDialog({
  open,
  actorUserId,
  request,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  request: ProcurementRequest | null;
  onClose: () => void;
}) {
  const addQuote = useAddQuotation();
  const [supplierName, setSupplierName] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [fileUrl, setFileUrl] = useState("");

  useEffect(() => {
    if (!open) return;
    setSupplierName("");
    setAmount("");
    setNotes("");
    setFileUrl("");
  }, [open, request?.id]);

  const submit = async () => {
    if (!request) return;
    if (!supplierName.trim()) {
      toast.error("Enter a supplier name");
      return;
    }
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed < 0) {
      toast.error("Enter a valid amount");
      return;
    }
    try {
      await addQuote.mutateAsync({
        requestId: request.id,
        supplierName: supplierName.trim(),
        amount: parsed,
        notes: notes.trim() || undefined,
        fileUrl: fileUrl.trim() || undefined,
        actorUserId,
        actorRole: "ADMIN_LOGISTICS",
      });
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <AnimatePresence>
      {open && request && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="quote-form-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.95, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 id="quote-form-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Add quotation
                </h2>
                <p className="font-sans text-xs text-slate-500">{request.title}</p>
              </div>
              <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Supplier</span>
                <input value={supplierName} onChange={(event) => setSupplierName(event.target.value)} placeholder="Metropolitan Computers" className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Amount (LKR)</span>
                <input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="185000" inputMode="decimal" className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Quote link (optional)</span>
                <input value={fileUrl} onChange={(event) => setFileUrl(event.target.value)} placeholder="https://…" className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t bg-muted/40 px-6 py-4">
              <button type="button" onClick={onClose} className="h-9 rounded-lg border bg-card px-4 text-sm hover:bg-muted">
                Cancel
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={addQuote.isPending}
                onClick={() => void submit()}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              >
                {addQuote.isPending ? "Saving…" : "Add quotation"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
