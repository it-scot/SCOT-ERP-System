"use client";

import { motion } from "framer-motion";
import { WriteButton } from "@/components/erp/WriteButton";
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
import { formatMoney, type ProcurementRequest } from "@/lib/assets";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

type ConfirmKind = "verify" | "reject" | null;

export function AssetProcurementPanel({
  requests,
  loading,
  error,
  actorUserId,
  actorRole,
  busyId,
  highlightedRequestId,
  onCreate,
  onSelect,
  onVerify,
  onReject,
}: {
  requests: ProcurementRequest[];
  loading: boolean;
  error: boolean;
  actorUserId: string;
  actorRole: Role;
  busyId?: string | null;
  highlightedRequestId?: string | null;
  onCreate: () => void;
  onSelect: (requestId: string, quotationId: string) => void;
  onVerify: (requestId: string) => Promise<void> | void;
  onReject: (requestId: string, reason: string) => Promise<void> | void;
}) {
  const highlightRef = useRef<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; requestId: string } | null>(null);

  useEffect(() => {
    if (!highlightedRequestId || !highlightRef.current) return;
    highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightedRequestId, requests.length]);
  const [rejectReason, setRejectReason] = useState("");
  const [working, setWorking] = useState(false);

  const runConfirm = async () => {
    if (!confirm) return;
    if (confirm.kind === "reject" && !rejectReason.trim()) {
      toast.error("Enter a rejection reason");
      return;
    }
    setWorking(true);
    try {
      if (confirm.kind === "verify") await onVerify(confirm.requestId);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs text-slate-500">
          New requests appear for Admin automatically. Quotations become ready for verification after
          Admin sends them to DI.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="btn-primary inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          New request
        </button>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No procurement requests yet
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {requests.map((request) => {
            const quotesReady =
              request.status === "SENT_TO_DI" ||
              request.status === "VERIFIED_BY_DI" ||
              request.status === "PENDING_COO" ||
              request.status === "APPROVED_BY_COO" ||
              request.status === "PURCHASED" ||
              request.status === "HANDED_OVER" ||
              request.status === "REJECTED";
            const canAct = request.status === "SENT_TO_DI";
            const selected = request.quotations.find((quote) => quote.isSelected);
            const canVerify = canAct && Boolean(selected);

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
                      Qty {request.quantity}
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

                {!quotesReady ? (
                  <p className="mt-3 font-sans text-xs text-slate-500">
                    {request.status === "PENDING"
                      ? "Waiting for Admin & Logistics to add quotations."
                      : "Admin is preparing quotations. They will appear here after Send to DI."}
                  </p>
                ) : request.quotations.length === 0 ? (
                  <p className="mt-3 font-sans text-xs text-slate-500">No quotations on this request.</p>
                ) : (
                  <div className="mt-3 grid gap-2">
                    {request.quotations.map((quote) => (
                      <WriteButton
                        key={quote.id}
                        type="button"
                        disabled={!canAct}
                        onClick={() => onSelect(request.id, quote.id)}
                        className={cn(
                          "w-full rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                          quote.isSelected
                            ? "border-gold bg-amber-50/70 dark:border-gold dark:bg-amber-950/30"
                            : "border-slate-200 hover:bg-muted/60 dark:border-border",
                          !canAct && "cursor-default hover:bg-transparent",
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
                    ))}
                  </div>
                )}

                {request.status === "PENDING_COO" && (
                  <p className="mt-3 font-sans text-xs text-slate-500">
                    Sent to COO for approval. Admin can purchase after COO approves.
                  </p>
                )}
                {request.status === "APPROVED_BY_COO" && (
                  <p className="mt-3 font-sans text-xs text-slate-500">
                    COO approved. Waiting for Admin to mark purchased.
                  </p>
                )}

                {canAct && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canVerify || busyId === request.id}
                      onClick={() => setConfirm({ kind: "verify", requestId: request.id })}
                      className="btn-primary h-8 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      Verify selected quotation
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
        open={confirm?.kind === "verify"}
        title="Verify selected quotation?"
        description="Confirm that the selected supplier quote is approved. The request will go to COO for final approval before Admin can purchase."
        confirmLabel="Verify and send to COO"
        confirming={working}
        onConfirm={() => void runConfirm()}
        onOpenChange={(open) => {
          if (!open && !working) setConfirm(null);
        }}
      />

      <ProcurementConfirmDialog
        open={confirm?.kind === "reject"}
        title="Reject quotation?"
        description="The request returns to Admin & Logistics so they can update quotations and send again."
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
