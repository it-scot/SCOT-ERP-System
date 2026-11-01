"use client";

import { motion } from "framer-motion";
import { ProcurementStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import { formatMoney, type ProcurementRequest } from "@/lib/assets";
import { cn } from "@/lib/utils";

export function AssetProcurementPanel({
  requests,
  loading,
  error,
  actorUserId,
  busyId,
  onCreate,
  onSelect,
  onVerify,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  actorUserId: string;
  busyId?: string | null;
  onCreate: () => void;
  onSelect: (requestId: string, quotationId: string) => void;
  onVerify: (requestId: string) => void;
}) {
  void actorUserId;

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
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">Could not load procurement requests</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs text-slate-500">
          Requests sent for Admin quotations. Verify the selected quote when you are ready.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex h-9 items-center rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
        >
          New request
        </button>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">No procurement requests yet</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((request) => {
            const selected = request.quotations.find((quote) => quote.isSelected);
            const canVerify = request.status === "QUOTATIONS_ADDED" && Boolean(selected);
            return (
              <motion.article
                key={request.id}
                layout
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">{request.title}</h3>
                    <p className="mt-1 font-sans text-xs text-slate-500">
                      Qty {request.quantity}
                      {request.linkedTicket ? ` · ${request.linkedTicket.ticketNo}` : ""}
                    </p>
                  </div>
                  <ProcurementStatusBadge status={request.status} />
                </div>
                <p className="mt-2 font-sans text-sm text-slate-600 dark:text-slate-300">{request.description}</p>
                <p className="mt-1 font-sans text-xs text-slate-500">{request.specifications}</p>

                {request.quotations.length === 0 ? (
                  <p className="mt-3 font-sans text-xs text-slate-500">Waiting for Admin to add quotations.</p>
                ) : (
                  <div className="mt-3 grid gap-2">
                    {request.quotations.map((quote) => (
                      <button
                        key={quote.id}
                        type="button"
                        disabled={request.status !== "QUOTATIONS_ADDED" && request.status !== "PENDING"}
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

                {canVerify && (
                  <button
                    type="button"
                    disabled={busyId === request.id}
                    onClick={() => onVerify(request.id)}
                    className="mt-3 h-8 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    Verify selected quotation
                  </button>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
