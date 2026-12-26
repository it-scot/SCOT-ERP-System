"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownToLine, Loader2, RotateCcw, Ticket, X } from "lucide-react";
import { useMemo, useState } from "react";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { SearchableTicketSelect } from "@/components/erp/assets/SearchableTicketSelect";
import { WriteButton } from "@/components/erp/WriteButton";
import { useReturnAssignment } from "@/hooks/use-assets";
import { useTickets } from "@/hooks/use-tickets";
import {
  ASSET_CONDITION_LABELS,
  ASSET_CONDITIONS,
  assetScopeRole,
  assignmentLabel,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
  type AssetCondition,
} from "@/lib/assets";

export function ReturnToStockDialog({
  open,
  assignment,
  asset,
  scope,
  actorUserId,
  onClose,
  onReturned,
}: {
  open: boolean;
  assignment: AssetAssignment | null;
  asset?: Asset | null;
  scope: AssetCategory;
  actorUserId: string;
  onClose: () => void;
  onReturned?: () => void;
}) {
  const actorRole = assetScopeRole(scope);
  const stockPoolLabel = scope === "IT" ? "Stock - DI" : "Stock - Admin";
  const returnMutation = useReturnAssignment();
  const ticketsQuery = useTickets(
    open && scope === "IT" && actorUserId
      ? { actorUserId, actorRole }
      : null,
  );

  const [draftKey, setDraftKey] = useState<string | null>(null);
  const [pickedCondition, setPickedCondition] = useState<AssetCondition | null>(null);
  const [linkedTicketId, setLinkedTicketId] = useState("");
  const [notes, setNotes] = useState("");

  const activeKey = assignment?.id ?? null;
  const isCurrentDraft = draftKey === activeKey;
  const condition =
    (isCurrentDraft ? pickedCondition : null) ?? asset?.condition ?? "GOOD";
  const effectiveTicketId = isCurrentDraft ? linkedTicketId : "";
  const effectiveNotes = isCurrentDraft ? notes : "";

  const handleClose = () => {
    setDraftKey(null);
    setPickedCondition(null);
    setLinkedTicketId("");
    setNotes("");
    onClose();
  };

  const ticketOptions = useMemo(
    () =>
      (ticketsQuery.data ?? []).map((t) => ({
        id: t.id,
        ticketNo: t.ticketNo,
        title: t.title,
        status: t.status,
      })),
    [ticketsQuery.data],
  );

  const assetCode = assignment?.asset?.assetCode ?? asset?.assetCode ?? "Asset";
  const assetName = assignment?.asset?.name ?? asset?.name ?? "";
  const holderLabel = assignmentLabel(assignment);

  const handleConfirm = async () => {
    if (!assignment || !actorUserId) return;
    try {
      await returnMutation.mutateAsync({
        assignmentId: assignment.id,
        condition,
        linkedTicketId:
          scope === "IT" && effectiveTicketId ? effectiveTicketId : undefined,
        notes: effectiveNotes.trim() || undefined,
        stockLabel: stockPoolLabel,
        actorUserId,
        actorRole,
      });
      onReturned?.();
      handleClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && assignment && (
          <motion.div
            className="fixed inset-0 z-[110] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-labelledby="return-to-stock-title"
              initial={{ scale: 0.98, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.98, y: 16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl dark:border-border"
            >
              <MobileSheetHandle />
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-border">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                    <RotateCcw className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2
                      id="return-to-stock-title"
                      className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100"
                    >
                      Return to {stockPoolLabel}
                    </h2>
                    <p className="mt-0.5 font-sans text-xs text-slate-500">
                      Close this assignment and move the asset back into available stock.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={returnMutation.isPending}
                  className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted cursor-pointer"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
                  <p className="font-mono text-xs font-semibold text-steel dark:text-primary">
                    {assetCode}
                  </p>
                  {assetName && (
                    <p className="mt-0.5 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {assetName}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      Current holder:{" "}
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">
                        {holderLabel}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <ArrowDownToLine className="size-3" />
                    Returns to: {stockPoolLabel} (Available)
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Return condition</span>
                  <select
                    value={condition}
                    onChange={(event) => {
                      setDraftKey(activeKey);
                      setPickedCondition(event.target.value as AssetCondition);
                    }}
                    className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                  >
                    {ASSET_CONDITIONS.map((value) => (
                      <option key={value} value={value}>
                        {ASSET_CONDITION_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </label>

                {scope === "IT" && (
                  <div className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      <Ticket className="size-3.5 text-steel" />
                      Linked Helpdesk issue ticket (optional)
                    </span>
                    <SearchableTicketSelect
                      tickets={ticketOptions}
                      value={effectiveTicketId}
                      onChange={(next) => {
                        setDraftKey(activeKey);
                        setLinkedTicketId(next);
                      }}
                      loading={ticketsQuery.isLoading}
                    />
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">
                    Return notes <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={effectiveNotes}
                    onChange={(event) => {
                      setDraftKey(activeKey);
                      setNotes(event.target.value);
                    }}
                    placeholder="Reason for return, accessories checked, or exception notes…"
                    className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 dark:border-border [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={returnMutation.isPending}
                  className="btn-outline h-9 rounded-lg px-4 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <WriteButton
                  type="button"
                  disabled={returnMutation.isPending}
                  onClick={() => void handleConfirm()}
                  className="btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold cursor-pointer"
                >
                  {returnMutation.isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Returning…
                    </>
                  ) : (
                    <>
                      <RotateCcw className="size-3.5" />
                      Return to {stockPoolLabel}
                    </>
                  )}
                </WriteButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
