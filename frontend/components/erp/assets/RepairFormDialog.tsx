"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useCreateRepair } from "@/hooks/use-assets";
import { useTickets } from "@/hooks/use-tickets";
import {
  REPAIR_STATUS_LABELS,
  REPAIR_TYPE_LABELS,
  REPAIR_TYPES,
  assetScopeRole,
  type Asset,
  type AssetCategory,
  type RepairStatus,
  type RepairType,
} from "@/lib/assets";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function RepairFormDialog({
  open,
  actorUserId,
  assets,
  presetAssetId,
  scope,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  assets: Asset[];
  presetAssetId?: string | null;
  scope: AssetCategory;
  onClose: () => void;
}) {
  const createRepair = useCreateRepair();
  const actorRole = assetScopeRole(scope);
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const ticketsQuery = useTickets({
    actorUserId,
    actorRole,
    sort: "createdAt",
  });
  const [assetId, setAssetId] = useState("");
  const [faultDescription, setFaultDescription] = useState("");
  const [repairType, setRepairType] = useState<RepairType>("INTERNAL");
  const [status, setStatus] = useState<RepairStatus>("PENDING");
  const [supplier, setSupplier] = useState("");
  const [linkedTicketId, setLinkedTicketId] = useState("");
  const [notes, setNotes] = useState("");
  const [parts, setParts] = useState<Array<{ name: string; quantity: string }>>([]);

  const eligible = useMemo(
    () => assets.filter((asset) => asset.status !== "RETIRED"),
    [assets],
  );

  useEffect(() => {
    if (!open) return;
    const preset = presetAssetId && eligible.some((asset) => asset.id === presetAssetId)
      ? presetAssetId
      : "";
    setAssetId(preset);
    setFaultDescription("");
    setRepairType("INTERNAL");
    setStatus("PENDING");
    setSupplier("");
    setLinkedTicketId("");
    setNotes("");
    setParts([]);
  }, [eligible, open, presetAssetId]);

  const submit = async () => {
    if (!assetId) {
      toast.error(`Select a ${noun} asset`);
      return;
    }
    if (!faultDescription.trim()) {
      toast.error("Describe the fault");
      return;
    }
    try {
      await createRepair.mutateAsync({
        assetId,
        faultDescription: faultDescription.trim(),
        repairType,
        status,
        supplier: supplier.trim() || undefined,
        linkedTicketId: linkedTicketId || undefined,
        notes: notes.trim() || undefined,
        partsReplaced: parts
          .filter((part) => part.name.trim())
          .map((part) => ({
            name: part.name.trim(),
            quantity: Number(part.quantity) || 1,
          })),
        actorUserId,
        actorRole,
      });
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="repair-form-title"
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
                <h2 id="repair-form-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Record repair
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  In Progress moves the asset to Under Repair. Completing it restores Assigned or Available.
                </p>
              </div>
              <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Asset</span>
                <select value={assetId} onChange={(event) => setAssetId(event.target.value)} className={field}>
                  <option value="">Select {noun} asset</option>
                  {eligible.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetCode} · {asset.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Fault</span>
                <textarea
                  rows={3}
                  value={faultDescription}
                  onChange={(event) => setFaultDescription(event.target.value)}
                  placeholder="What failed?"
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Repair type</span>
                  <select value={repairType} onChange={(event) => setRepairType(event.target.value as RepairType)} className={field}>
                    {REPAIR_TYPES.map((option) => (
                      <option key={option} value={option}>
                        {REPAIR_TYPE_LABELS[option]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Status</span>
                  <select value={status} onChange={(event) => setStatus(event.target.value as RepairStatus)} className={field}>
                    <option value="PENDING">{REPAIR_STATUS_LABELS.PENDING}</option>
                    <option value="IN_PROGRESS">{REPAIR_STATUS_LABELS.IN_PROGRESS}</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Supplier (external)</span>
                <input value={supplier} onChange={(event) => setSupplier(event.target.value)} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Linked ticket (optional)</span>
                <select value={linkedTicketId} onChange={(event) => setLinkedTicketId(event.target.value)} className={field}>
                  <option value="">None</option>
                  {(ticketsQuery.data ?? []).map((ticket) => (
                    <option key={ticket.id} value={ticket.id}>
                      {ticket.ticketNo} · {ticket.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Parts replaced</span>
                  <button
                    type="button"
                    onClick={() => setParts((current) => [...current, { name: "", quantity: "1" }])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-steel hover:underline dark:text-primary"
                  >
                    <Plus className="size-3" /> Add part
                  </button>
                </div>
                {parts.map((part, index) => (
                  <div key={index} className="grid grid-cols-[1fr_88px_32px] gap-2">
                    <input
                      value={part.name}
                      onChange={(event) =>
                        setParts((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, name: event.target.value } : row,
                          ),
                        )
                      }
                      placeholder="SSD, RAM…"
                      className={field}
                    />
                    <input
                      value={part.quantity}
                      onChange={(event) =>
                        setParts((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, quantity: event.target.value } : row,
                          ),
                        )
                      }
                      className={field}
                    />
                    <button
                      type="button"
                      onClick={() => setParts((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                      className="grid size-10 place-items-center rounded-lg hover:bg-muted"
                      aria-label="Remove part"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button type="button" onClick={onClose} className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer">
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={createRepair.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {createRepair.isPending ? "Saving…" : "Record repair"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
