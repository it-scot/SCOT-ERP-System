"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { SearchableTicketSelect } from "@/components/erp/assets/SearchableTicketSelect";
import { useCreateProcurement } from "@/hooks/use-assets";
import { useTickets } from "@/hooks/use-tickets";
import type { AssetCategory } from "@/lib/assets";
import type { Role } from "@/lib/users";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function ProcurementFormDialog({
  open,
  actorUserId,
  actorRole = "DI",
  category = "IT",
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  actorRole?: Role;
  category?: AssetCategory;
  onClose: () => void;
}) {
  const isNonIt = category === "NON_IT";
  const createRequest = useCreateProcurement();
  const ticketsQuery = useTickets({
    actorUserId,
    actorRole: "DI",
    sort: "createdAt",
  });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [specifications, setSpecifications] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [linkedTicketId, setLinkedTicketId] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDescription("");
    setSpecifications("");
    setQuantity("1");
    setLinkedTicketId("");
  }, [open]);

  const submit = async () => {
    if (!title.trim() || !description.trim() || !specifications.trim()) {
      toast.error("Please complete the request details");
      return;
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      toast.error("Quantity must be at least 1");
      return;
    }
    try {
      await createRequest.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        specifications: specifications.trim(),
        quantity: qty,
        linkedTicketId: isNonIt ? undefined : linkedTicketId || undefined,
        category,
        requestedById: actorUserId,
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
            aria-labelledby="procurement-form-title"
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
                  id="procurement-form-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {isNonIt ? "New Non-IT procurement" : "New procurement request"}
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  {isNonIt
                    ? "Admin-led flow: add quotations, select one, send to COO, then purchase into Admin stock."
                    : "Admin & Logistics adds quotations, then sends them back for your verification."}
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
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={
                    isNonIt
                      ? "Office chairs for Staff Lounge"
                      : "Replacement laptops for ME"
                  }
                  className={field}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Quantity</span>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className={field}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Description</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Specifications</span>
                <textarea
                  rows={3}
                  value={specifications}
                  onChange={(event) => setSpecifications(event.target.value)}
                  placeholder={
                    isNonIt
                      ? "Ergonomic, black, max load 120kg…"
                      : "i7, 16GB RAM, 512GB SSD…"
                  }
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              {!isNonIt && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium">Linked ticket (optional)</span>
                  <SearchableTicketSelect
                    tickets={ticketsQuery.data ?? []}
                    value={linkedTicketId}
                    onChange={setLinkedTicketId}
                    loading={ticketsQuery.isLoading}
                  />
                  <p className="text-[11px] text-slate-500">
                    Only Open, In Progress, and Reopened tickets are listed. Type to search.
                  </p>
                </div>
              )}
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
                pending={createRequest.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {createRequest.isPending ? "Submitting…" : "Create request"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
