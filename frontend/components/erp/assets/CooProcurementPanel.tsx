"use client";

import { motion } from "framer-motion";
import { FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ProcurementActivityLog } from "@/components/erp/assets/ProcurementActivityLog";
import { ProcurementComments } from "@/components/erp/assets/ProcurementComments";
import { ProcurementConfirmDialog } from "@/components/erp/assets/ProcurementConfirmDialog";
import { ProcurementTimeline } from "@/components/erp/assets/ProcurementTimeline";
import {
  ProcurementCategoryBadge,
  ProcurementStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { formatMoney, isNonItProcurement, type ProcurementRequest } from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

type ConfirmKind = "approve" | "reject" | null;

export function CooProcurementPanel({
  requests,
  loading,
  error,
  actorUserId,
  actorRole,
  busyId,
  highlightedRequestId,
  onApprove,
  onReject,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  actorUserId: string;
  actorRole: Role;
  busyId?: string | null;
  highlightedRequestId?: string | null;
  onApprove: (requestId: string) => Promise<void> | void;
  onReject: (requestId: string, reason: string) => Promise<void> | void;
}) {
  const highlightRef = useRef<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; requestId: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!highlightedRequestId || !highlightRef.current) return;
    highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightedRequestId, requests.length]);

  const runConfirm = async () => {
    if (!confirm) return;
    if (confirm.kind === "reject" && !rejectReason.trim()) {
      toast.error("Enter a rejection reason");
      return;
    }
    setWorking(true);
    try {
      if (confirm.kind === "approve") await onApprove(confirm.requestId);
      if (confirm.kind === "reject") await onReject(confirm.requestId, rejectReason.trim());
      setConfirm(null);
      setRejectReason("");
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

  const pending = requests.filter((row) => row.status === "PENDING_COO");
  const others = requests.filter((row) => row.status !== "PENDING_COO");

  return (
    <div className="space-y-4">
      <p className="font-sans text-xs text-slate-500">
        Approve or reject IT (DI-verified) and Non-IT (Admin-selected) quotations. CFO / Finance are
        notified on approval; Admin proceeds to purchase.
      </p>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No procurement requests yet
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {[...pending, ...others].map((request) => {
            const canAct = request.status === "PENDING_COO";
            const selected = request.quotations.find((quote) => quote.isSelected);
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
                      {isNonItProcurement(request) ? " · Admin-led Non-IT" : ""}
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

                {canAct && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!selected || busyId === request.id}
                      onClick={() => setConfirm({ kind: "approve", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === request.id}
                      onClick={() => {
                        setRejectReason("");
                        setConfirm({ kind: "reject", requestId: request.id });
                      }}
                      className="h-8 rounded-lg border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    >
                      Reject
                    </button>
                  </div>
                )}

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

      <ProcurementConfirmDialog
        open={confirm?.kind === "approve"}
        title="Approve procurement?"
        description="Admin can proceed to purchase. CFO and Finance will be notified."
        confirmLabel="Approve"
        confirming={working}
        onConfirm={() => void runConfirm()}
        onOpenChange={(open) => {
          if (!open && !working) setConfirm(null);
        }}
      />

      <ProcurementConfirmDialog
        open={confirm?.kind === "reject"}
        title="Reject procurement?"
        description="The request returns to Admin & Logistics with your reason so quotations can be revised."
        confirmLabel="Reject and return"
        confirming={working}
        tone="danger"
        onConfirm={() => void runConfirm()}
        onOpenChange={(open) => {
          if (!open && !working) {
            setConfirm(null);
            setRejectReason("");
          }
        }}
      >
        <label className="block space-y-1.5 px-1">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
            Rejection reason
          </span>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="Why should Admin revise these quotations?"
            className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
      </ProcurementConfirmDialog>
    </div>
  );
}
