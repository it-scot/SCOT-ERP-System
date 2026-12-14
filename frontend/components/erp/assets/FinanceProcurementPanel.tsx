"use client";

import { motion } from "framer-motion";
import { FileText } from "lucide-react";
import { useEffect, useRef } from "react";
import { ProcurementActivityLog } from "@/components/erp/assets/ProcurementActivityLog";
import { ProcurementTimeline } from "@/components/erp/assets/ProcurementTimeline";
import {
  ProcurementCategoryBadge,
  ProcurementStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { formatMoney, type ProcurementRequest } from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

/** View-only procurement list for Finance HOD. */
export function FinanceProcurementPanel({
  requests,
  loading,
  error,
  highlightedRequestId,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  highlightedRequestId?: string | null;
}) {
  const highlightRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!highlightedRequestId || !highlightRef.current) return;
    highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightedRequestId, requests.length]);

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
        View-only access to campus procurement. You are notified when COO approves a request.
      </p>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No procurement requests yet
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((request) => {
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
                      Qty {request.quantity} · {formatStaffCardName(request.requestedBy)}
                      {request.linkedTicket ? ` · ${request.linkedTicket.ticketNo}` : ""}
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

                {request.quotations.length > 0 && (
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
                            className="mt-1 inline-flex items-center gap-1 text-steel hover:underline dark:text-primary"
                          >
                            <FileText className="size-3" />
                            {quote.fileName ?? "View PDF"}
                          </a>
                        )}
                        {quote.isSelected && (
                          <p className="mt-1 text-amber-700 dark:text-amber-300">Selected</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <ProcurementActivityLog
                  activities={request.activities ?? []}
                  defaultOpen={highlighted}
                />
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
