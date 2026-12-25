"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { Paperclip, UploadCloud, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useCreateTicket } from "@/hooks/use-tickets";
import { useSettings } from "@/hooks/use-settings";
import { assertTicketAttachmentFile, TICKET_ATTACHMENT_ACCEPT } from "@/lib/files";
import { cvFileToDataUrl } from "@/lib/profile";
import {
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  type TicketCategory,
} from "@/lib/tickets";
import type { Role } from "@/lib/users";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function RaiseTicketDialog({
  open,
  actorUserId,
  actorRole,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  actorRole: Role;
  onClose: () => void;
}) {
  const createTicket = useCreateTicket(actorUserId);
  const settingsQuery = useSettings();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TicketCategory>("HARDWARE");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);

  const reset = () => {
    setTitle("");
    setDescription("");
    setCategory("HARDWARE");
    setFile(null);
  };

  const close = () => {
    if (createTicket.isPending) return;
    reset();
    onClose();
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (!description.trim()) {
      toast.error("Please describe the issue");
      return;
    }

    let attachmentUrl: string | undefined;
    let attachmentFileName: string | undefined;
    if (file) {
      const maxMb = Math.max(
        settingsQuery.data?.maxPhotoSizeMB ?? 2,
        settingsQuery.data?.maxDocumentSizeMB ?? 5,
      );
      try {
        assertTicketAttachmentFile(file, maxMb);
        attachmentUrl = await cvFileToDataUrl(file);
        attachmentFileName = file.name;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not attach file");
        return;
      }
    }

    try {
      await createTicket.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        category,
        attachmentUrl,
        attachmentFileName,
        createdById: actorUserId,
        actorRole,
      });
      reset();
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
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-labelledby="raise-ticket-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b px-6 py-4">
              <div>
                <h2 id="raise-ticket-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Raise IT support ticket
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  Tickets go to Digital Infrastructure. You will see live progress and chat.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Title</span>
                <input
                  autoFocus
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Projector not turning on in Hall 2"
                  className={field}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Category</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value as TicketCategory)}
                  className={field}
                >
                  {TICKET_CATEGORIES.map((option) => (
                    <option key={option} value={option}>
                      {TICKET_CATEGORY_LABELS[option]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What happened, and where?"
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label
                onDragOver={(event) => {
                  event.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDrag(false);
                  const next = event.dataTransfer.files[0];
                  if (next) setFile(next);
                }}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  drag ? "border-steel bg-accent" : "hover:bg-muted/60"
                }`}
              >
                <UploadCloud className="size-6 text-steel dark:text-primary" />
                <span className="text-sm font-medium">Drop a screenshot or PDF, or click to upload</span>
                <span className="text-[11px] text-muted-foreground">JPG, PNG, WEBP, PDF · optional</span>
                <input
                  type="file"
                  accept={TICKET_ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </label>
              {file && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
                  <Paperclip className="size-3" />
                  {file.name}
                  <button type="button" onClick={() => setFile(null)} className="ml-1 hover:text-rose-600">
                    <X className="size-3" />
                  </button>
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={close}
                className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={createTicket.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {createTicket.isPending ? "Submitting…" : "Submit ticket"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
