"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { FileText, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useAddQuotationsBatch } from "@/hooks/use-assets";
import { useSettings } from "@/hooks/use-settings";
import type { ProcurementRequest, QuotationItemPayload } from "@/lib/assets";
import { assertPdfFile, PDF_ACCEPT, readFileAsDataUrl } from "@/lib/files";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

type DraftQuote = {
  key: string;
  supplierName: string;
  amount: string;
  notes: string;
  fileUrl?: string;
  fileName?: string;
};

function emptyDraft(): DraftQuote {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    supplierName: "",
    amount: "",
    notes: "",
  };
}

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
  const addBatch = useAddQuotationsBatch();
  const { data: settings } = useSettings();
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;
  const [drafts, setDrafts] = useState<DraftQuote[]>([emptyDraft()]);

  useEffect(() => {
    if (!open) return;
    setDrafts([emptyDraft()]);
  }, [open, request?.id]);

  const updateDraft = (key: string, patch: Partial<DraftQuote>) => {
    setDrafts((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeDraft = (key: string) => {
    setDrafts((rows) => (rows.length <= 1 ? rows : rows.filter((row) => row.key !== key)));
  };

  const attachPdf = async (key: string, file: File | undefined) => {
    if (!file) return;
    try {
      assertPdfFile(file, maxDocumentSizeMB);
      const fileUrl = await readFileAsDataUrl(file);
      updateDraft(key, { fileUrl, fileName: file.name });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid PDF file");
    }
  };

  const submit = async () => {
    if (!request) return;
    const quotations: QuotationItemPayload[] = [];
    for (const [index, draft] of drafts.entries()) {
      if (!draft.supplierName.trim()) {
        toast.error(`Enter a supplier name for quotation ${index + 1}`);
        return;
      }
      const amount = Number(draft.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        toast.error(`Enter a valid amount for quotation ${index + 1}`);
        return;
      }
      quotations.push({
        supplierName: draft.supplierName.trim(),
        amount,
        notes: draft.notes.trim() || undefined,
        fileUrl: draft.fileUrl,
        fileName: draft.fileName,
      });
    }

    try {
      await addBatch.mutateAsync({
        requestId: request.id,
        quotations,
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
        {open && request && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="quote-form-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b px-6 py-4">
              <div>
                <h2
                  id="quote-form-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Add quotations
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  {request.title} · add one or more supplier quotes, then save together
                </p>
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
              {drafts.map((draft, index) => (
                <div
                  key={draft.key}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-border dark:bg-muted/20"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Quotation {index + 1}
                    </p>
                    {drafts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDraft(draft.key)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="size-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5 sm:col-span-1">
                      <span className="text-xs font-medium">Supplier</span>
                      <input
                        value={draft.supplierName}
                        onChange={(event) =>
                          updateDraft(draft.key, { supplierName: event.target.value })
                        }
                        placeholder="Metropolitan Computers"
                        className={field}
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium">Amount (LKR)</span>
                      <input
                        value={draft.amount}
                        onChange={(event) => updateDraft(draft.key, { amount: event.target.value })}
                        placeholder="185000"
                        inputMode="decimal"
                        className={field}
                      />
                    </label>
                    <label className="block space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-medium">Notes (optional)</span>
                      <textarea
                        rows={2}
                        value={draft.notes}
                        onChange={(event) => updateDraft(draft.key, { notes: event.target.value })}
                        className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                    </label>
                    <div className="sm:col-span-2">
                      <span className="text-xs font-medium">PDF quote (optional)</span>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <label className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium">
                          <FileText className="size-3.5" />
                          Upload PDF
                          <input
                            type="file"
                            accept={PDF_ACCEPT}
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              event.target.value = "";
                              void attachPdf(draft.key, file);
                            }}
                          />
                        </label>
                        {draft.fileName ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                            {draft.fileName}
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(draft.key, { fileUrl: undefined, fileName: undefined })
                              }
                              className="opacity-70 hover:opacity-100"
                              aria-label="Remove PDF"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">PDF up to {maxDocumentSizeMB} MB</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => setDrafts((rows) => [...rows, emptyDraft()])}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-medium text-slate-600 hover:bg-muted dark:border-border dark:text-slate-300"
              >
                <Plus className="size-3.5" />
                Add another quotation
              </button>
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
                pending={addBatch.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {addBatch.isPending
                  ? "Saving…"
                  : drafts.length === 1
                    ? "Save quotation"
                    : `Save ${drafts.length} quotations`}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
