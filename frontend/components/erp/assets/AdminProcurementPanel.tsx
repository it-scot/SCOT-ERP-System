"use client";

import { motion } from "framer-motion";
import { ProcurementStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { formatMoney, type ProcurementRequest } from "@/lib/assets";
import { cn } from "@/lib/utils";

export function AdminProcurementPanel({
  requests,
  loading,
  error,
  busyId,
  onAddQuote,
  onSelect,
  onPurchase,
  onHandOver,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  busyId?: string | null;
  onAddQuote: (requestId: string) => void;
  onSelect: (requestId: string, quotationId: string) => void;
  onPurchase: (requestId: string) => void;
  onHandOver: (requestId: string) => void;
}) {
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

  return (
    <div className="space-y-4">
      <p className="font-sans text-xs text-slate-500">
        Requests from Digital Infrastructure. Add quotations, select one, then mark purchased and handed over after DI verifies.
      </p>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No procurement requests from DI yet
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((request) => {
            const selected = request.quotations.find((quote) => quote.isSelected);
            const canQuote = request.status !== "HANDED_OVER" && request.status !== "REJECTED";
            const canSelect = request.status === "PENDING" || request.status === "QUOTATIONS_ADDED";
            const canPurchase = request.status === "VERIFIED_BY_DI";
            const canHandOver = request.status === "PURCHASED";
            return (
              <motion.article
                key={request.id}
                layout
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {request.title}
                    </h3>
                    <p className="mt-1 font-sans text-xs text-slate-500">
                      Qty {request.quantity} · requested by {request.requestedBy.fullName}
                      {request.linkedTicket ? ` · ${request.linkedTicket.ticketNo} · ${request.linkedTicket.title}` : ""}
                    </p>
                  </div>
                  <ProcurementStatusBadge status={request.status} />
                </div>
                <p className="mt-2 font-sans text-sm text-slate-600 dark:text-slate-300">{request.description}</p>
                <p className="mt-1 font-sans text-xs text-slate-500">{request.specifications}</p>

                {request.quotations.length === 0 ? (
                  <p className="mt-3 font-sans text-xs text-slate-500">No quotations yet.</p>
                ) : (
                  <div className="mt-3 grid gap-2">
                    {request.quotations.map((quote) => (
                      <button
                        key={quote.id}
                        type="button"
                        disabled={!canSelect}
                        onClick={() => onSelect(request.id, quote.id)}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                          quote.isSelected
                            ? "border-gold bg-amber-50/70 dark:border-gold dark:bg-amber-950/30"
                            : "border-slate-200 hover:bg-muted/60 dark:border-border",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800 dark:text-slate-100">{quote.supplierName}</span>
                          <span>{formatMoney(quote.amount)}</span>
                        </div>
                        {quote.notes && <p className="mt-1 text-slate-500">{quote.notes}</p>}
                        {quote.isSelected && <p className="mt-1 text-amber-700 dark:text-amber-300">Selected</p>}
                      </button>
                    ))}
                  </div>
                )}

                {request.status === "QUOTATIONS_ADDED" && selected && (
                  <p className="mt-3 font-sans text-xs text-slate-500">Waiting for DI to verify the selected quotation.</p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {canQuote && (
                    <button
                      type="button"
                      onClick={() => onAddQuote(request.id)}
                      className="h-8 rounded-lg border px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98]"
                    >
                      Add quotation
                    </button>
                  )}
                  {canPurchase && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => onPurchase(request.id)}
                      className="h-8 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                    >
                      Mark purchased
                    </button>
                  )}
                  {canHandOver && (
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => onHandOver(request.id)}
                      className="h-8 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                    >
                      Mark handed over
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
