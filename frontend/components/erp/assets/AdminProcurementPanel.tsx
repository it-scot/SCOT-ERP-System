"use client";

import { motion } from "framer-motion";
import { WriteButton } from "@/components/erp/WriteButton";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProcurementActivityLog } from "@/components/erp/assets/ProcurementActivityLog";
import { ProcurementComments } from "@/components/erp/assets/ProcurementComments";
import { ProcurementConfirmDialog } from "@/components/erp/assets/ProcurementConfirmDialog";
import { ProcurementTimeline } from "@/components/erp/assets/ProcurementTimeline";
import {
  ProcurementCategoryBadge,
  ProcurementStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import {
  formatMoney,
  isNonItProcurement,
  isProcurementEditable,
  type ProcurementRequest,
  type Quotation,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

type ConfirmKind = "send" | "sendCoo" | "purchase" | "handover" | null;
type CategoryFilter = "ALL" | "IT" | "NON_IT";

export function AdminProcurementPanel({
  requests,
  loading,
  error,
  busyId,
  actorUserId,
  actorRole,
  highlightedRequestId,
  onCreateNonIt,
  onAddQuote,
  onEditQuote,
  onDeleteQuote,
  onSelect,
  onSendToDi,
  onSendToCoo,
  onPurchase,
  onHandOver,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  busyId?: string | null;
  actorUserId: string;
  actorRole: Role;
  highlightedRequestId?: string | null;
  onCreateNonIt: () => void;
  onAddQuote: (requestId: string) => void;
  onEditQuote: (request: ProcurementRequest, quotation: Quotation) => void;
  onDeleteQuote: (requestId: string, quotationId: string) => void;
  onSelect: (requestId: string, quotationId: string) => void;
  onSendToDi: (requestId: string) => Promise<void> | void;
  onSendToCoo: (requestId: string) => Promise<void> | void;
  onPurchase: (requestId: string) => Promise<void> | void;
  onHandOver: (requestId: string) => Promise<void> | void;
}) {
  const highlightRef = useRef<HTMLElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");

  useEffect(() => {
    if (!highlightedRequestId || !highlightRef.current) return;
    highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightedRequestId, requests.length]);
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; requestId: string } | null>(null);
  const [working, setWorking] = useState(false);

  const filtered = useMemo(() => {
    if (categoryFilter === "ALL") return requests;
    return requests.filter((row) =>
      categoryFilter === "NON_IT" ? isNonItProcurement(row) : !isNonItProcurement(row),
    );
  }, [categoryFilter, requests]);

  const runConfirm = async () => {
    if (!confirm) return;
    setWorking(true);
    try {
      if (confirm.kind === "send") await onSendToDi(confirm.requestId);
      if (confirm.kind === "sendCoo") await onSendToCoo(confirm.requestId);
      if (confirm.kind === "purchase") await onPurchase(confirm.requestId);
      if (confirm.kind === "handover") await onHandOver(confirm.requestId);
      setConfirm(null);
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="h-32 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
          Could not load procurement requests
        </p>
      </div>
    );
  }

  const confirmCopy =
    confirm?.kind === "send"
      ? {
          title: "Send quotations to DI?",
          description:
            "DI will be able to select and verify a quotation. You will not be able to edit quotations until DI rejects or the request returns to Admin.",
          confirmLabel: "Send to DI",
        }
      : confirm?.kind === "sendCoo"
        ? {
            title: "Send selected quotation to COO?",
            description:
              "COO will approve or reject this Non-IT purchase. Quotations stay locked until COO decides.",
            confirmLabel: "Send to COO",
          }
        : confirm?.kind === "purchase"
          ? {
              title: "Mark as purchased?",
              description:
                requests.find((row) => row.id === confirm.requestId)?.category === "NON_IT"
                  ? "Confirm purchase. The item goes to Admin stock (no handover)."
                  : "Confirm that the COO-approved quotation has been purchased.",
              confirmLabel: "Mark purchased",
            }
          : confirm?.kind === "handover"
            ? {
                title: "Mark as handed over?",
                description: "Confirm that the purchased items have been handed over to DI.",
                confirmLabel: "Mark handed over",
              }
            : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl font-sans text-xs text-slate-500">
          IT requests come from Digital Infrastructure (quotes → DI → COO → purchase → handover).
          Non-IT requests are Admin-led (quotes → select → COO → purchase into Admin stock).
        </p>
        <button
          type="button"
          onClick={onCreateNonIt}
          className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <Plus className="size-3.5" />
          New Non-IT request
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "ALL", label: "All" },
            { id: "IT", label: "IT (from DI)" },
            { id: "NON_IT", label: "Non-IT (Admin)" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategoryFilter(item.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              categoryFilter === item.id
                ? "border-navy bg-navy text-white dark:border-primary dark:bg-primary"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-300",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            {categoryFilter === "NON_IT"
              ? "No Non-IT procurement requests yet"
              : categoryFilter === "IT"
                ? "No IT procurement requests from DI yet"
                : "No procurement requests yet"}
          </p>
          {categoryFilter !== "IT" && (
            <button
              type="button"
              onClick={onCreateNonIt}
              className="btn-outline mt-4 h-9 rounded-lg px-3 text-xs font-medium cursor-pointer"
            >
              Create Non-IT request
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((request) => {
            const nonIt = isNonItProcurement(request);
            const editable = isProcurementEditable(request.status, request.category ?? "IT");
            const hasSelected = request.quotations.some((quote) => quote.isSelected);
            const canSendToDi =
              !nonIt &&
              (request.status === "QUOTATIONS_ADDED" || request.status === "REJECTED") &&
              request.quotations.length > 0;
            const canSendToCoo =
              nonIt &&
              request.status === "QUOTATIONS_ADDED" &&
              request.quotations.length > 0 &&
              hasSelected;
            const canPurchase = request.status === "APPROVED_BY_COO";
            const canHandOver = !nonIt && request.status === "PURCHASED";
            const locked = !editable;
            const awaitingCoo =
              request.status === "PENDING_COO" ||
              (!nonIt && request.status === "VERIFIED_BY_DI");

            const highlighted = highlightedRequestId === request.id;
            return (
              <motion.article
                key={request.id}
                ref={highlighted ? highlightRef : undefined}
                layout
                className={cn(
                  "rounded-2xl border bg-white/90 p-4 shadow-sm backdrop-blur-md dark:bg-card/90",
                  highlighted
                    ? "border-gold ring-2 ring-amber-200/70 dark:ring-amber-900/50"
                    : "border-slate-200/80 dark:border-border",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {request.title}
                      </h3>
                      <ProcurementCategoryBadge category={request.category ?? "IT"} />
                    </div>
                    <p className="mt-1 font-sans text-xs text-slate-500">
                      Qty {request.quantity} · requested by {formatStaffCardName(request.requestedBy)}
                      {request.linkedTicket
                        ? ` · ${request.linkedTicket.ticketNo} · ${request.linkedTicket.title}`
                        : ""}
                    </p>
                  </div>
                  <ProcurementStatusBadge
                    status={request.status}
                    category={request.category ?? "IT"}
                  />
                </div>
                <p className="mt-2 font-sans text-sm text-slate-600 dark:text-slate-300">
                  {request.description}
                </p>
                <p className="mt-1 font-sans text-xs text-slate-500">{request.specifications}</p>

                <ProcurementTimeline
                  status={request.status}
                  rejectionReason={request.rejectionReason}
                  request={request}
                />

                {request.quotations.length === 0 ? (
                  <p className="mt-3 font-sans text-xs text-slate-500">No quotations yet.</p>
                ) : (
                  <div className="mt-3 grid gap-2">
                    {request.quotations.map((quote) => (
                      <div
                        key={quote.id}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-xs",
                          quote.isSelected
                            ? "border-gold bg-amber-50/70 dark:border-gold dark:bg-amber-950/30"
                            : "border-slate-200 dark:border-border",
                        )}
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                          <WriteButton
                            type="button"
                            disabled={!editable}
                            onClick={() => onSelect(request.id, quote.id)}
                            className="min-w-0 w-full flex-1 text-left disabled:cursor-default"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-800 dark:text-slate-100">
                                {quote.supplierName}
                              </span>
                              <span>{formatMoney(quote.amount)}</span>
                            </div>
                            {quote.notes && <p className="mt-1 text-slate-500">{quote.notes}</p>}
                            {quote.fileUrl && (
                              <a
                                href={quote.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(event) => event.stopPropagation()}
                                className="mt-1 inline-flex items-center gap-1 text-steel hover:underline dark:text-primary"
                              >
                                <FileText className="size-3" />
                                {quote.fileName ?? "View PDF"}
                              </a>
                            )}
                            {quote.isSelected && (
                              <p className="mt-1 text-amber-700 dark:text-amber-300">Selected</p>
                            )}
                          </WriteButton>
                          {editable && (
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => onEditQuote(request, quote)}
                                className="btn-outline grid size-7 place-items-center rounded-md cursor-pointer"
                                aria-label="Edit quotation"
                              >
                                <Pencil className="size-3.5" />
                              </button>
                              <WriteButton
                                type="button"
                                spinner="replace"
                                pending={busyId === request.id}
                                onClick={() => onDeleteQuote(request.id, quote.id)}
                                className="grid size-7 place-items-center rounded-md border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                aria-label="Delete quotation"
                              >
                                <Trash2 className="size-3.5" />
                              </WriteButton>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {locked && !nonIt && request.status === "SENT_TO_DI" && (
                  <p className="mt-3 font-sans text-xs text-slate-500">
                    Quotations are locked while DI reviews this request.
                  </p>
                )}
                {awaitingCoo && (
                  <p className="mt-3 font-sans text-xs text-slate-500">
                    {nonIt
                      ? "Sent to COO — waiting for approval before purchase."
                      : "DI verified — waiting for COO approval before purchase."}
                  </p>
                )}
                {nonIt && request.status === "PURCHASED" && (
                  <p className="mt-3 font-sans text-xs text-emerald-700 dark:text-emerald-300">
                    Purchased into Admin stock. No handover step for Non-IT.
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {editable && (
                    <button
                      type="button"
                      onClick={() => onAddQuote(request.id)}
                      className="btn-outline h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                      Add quotations
                    </button>
                  )}
                  {canSendToDi && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => setConfirm({ kind: "send", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Send to DI
                    </button>
                  )}
                  {canSendToCoo && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => setConfirm({ kind: "sendCoo", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Send to COO
                    </button>
                  )}
                  {canPurchase && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => setConfirm({ kind: "purchase", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Mark purchased
                    </button>
                  )}
                  {canHandOver && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => setConfirm({ kind: "handover", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Mark handed over
                    </button>
                  )}
                </div>

                <ProcurementActivityLog
                  activities={request.activities ?? []}
                  defaultOpen={highlighted}
                />

                <ProcurementComments
                  requestId={request.id}
                  actorUserId={actorUserId}
                  actorRole={actorRole}
                  defaultOpen={highlighted}
                  initialComments={request.comments}
                />
              </motion.article>
            );
          })}
        </div>
      )}

      {confirmCopy && (
        <ProcurementConfirmDialog
          open={Boolean(confirm)}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmLabel={confirmCopy.confirmLabel}
          confirming={working}
          onConfirm={() => void runConfirm()}
          onOpenChange={(open) => {
            if (!open && !working) setConfirm(null);
          }}
        />
      )}
    </div>
  );
}
