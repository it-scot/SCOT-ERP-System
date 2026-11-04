"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useUpdateQuotation } from "@/hooks/use-assets";
import { useSettings } from "@/hooks/use-settings";
import type { ProcurementRequest, Quotation } from "@/lib/assets";
import { assertPdfFile, PDF_ACCEPT, readFileAsDataUrl } from "@/lib/files";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function QuotationEditDialog({
  open,
  actorUserId,
  request,
  quotation,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  request: ProcurementRequest | null;
  quotation: Quotation | null;
  onClose: () => void;
}) {
  const updateQuote = useUpdateQuotation();
  const { data: settings } = useSettings();
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;
  const [supplierName, setSupplierName] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !quotation) return;
    setSupplierName(quotation.supplierName);
    setAmount(String(quotation.amount));
    setNotes(quotation.notes ?? "");
    setFileUrl(quotation.fileUrl);
    setFileName(quotation.fileName);
  }, [open, quotation]);

  const attachPdf = async (file: File | undefined) => {
    if (!file) return;
    try {
      assertPdfFile(file, maxDocumentSizeMB);
      const dataUrl = await readFileAsDataUrl(file);
      setFileUrl(dataUrl);
      setFileName(file.name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid PDF file");
    }
  };

  const submit = async () => {
    if (!request || !quotation) return;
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
      await updateQuote.mutateAsync({
        requestId: request.id,
        quotationId: quotation.id,
        supplierName: supplierName.trim(),
        amount: parsed,
        notes: notes.trim() || null,
        fileUrl,
        fileName,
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
      {open && request && quotation && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="quote-edit-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.95, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2
                  id="quote-edit-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Edit quotation
                </h2>
                <p className="font-sans text-xs text-slate-500">{request.title}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Supplier</span>
                <input
                  value={supplierName}
                  onChange={(event) => setSupplierName(event.target.value)}
                  className={field}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Amount (LKR)</span>
                <input
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  inputMode="decimal"
                  className={field}
                />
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
              <div>
                <span className="text-xs font-medium">PDF quote</span>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-3 text-xs font-medium hover:bg-muted">
                    <FileText className="size-3.5" />
                    {fileName ? "Replace PDF" : "Upload PDF"}
                    <input
                      type="file"
                      accept={PDF_ACCEPT}
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void attachPdf(file);
                      }}
                    />
                  </label>
                  {fileName && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                      {fileName}
                      <button
                        type="button"
                        onClick={() => {
                          setFileUrl(null);
                          setFileName(null);
                        }}
                        className="opacity-70 hover:opacity-100"
                        aria-label="Remove PDF"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t bg-muted/40 px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border bg-card px-4 text-sm hover:bg-muted"
              >
                Cancel
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={updateQuote.isPending}
                onClick={() => void submit()}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              >
                {updateQuote.isPending ? "Saving…" : "Save changes"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
