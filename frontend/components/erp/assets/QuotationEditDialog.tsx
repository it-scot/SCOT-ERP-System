"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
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
    <ModalPortal>
      <AnimatePresence>
        {open && request && quotation && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="quote-edit-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b px-6 py-4">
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
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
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
                  <label className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium">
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
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={onClose}
                className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={updateQuote.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {updateQuote.isPending ? "Saving…" : "Save changes"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
