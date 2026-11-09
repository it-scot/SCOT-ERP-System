"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Paperclip, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useDeliverInterDeptRequest } from "@/hooks/use-inter-dept-requests";
import { useSettings } from "@/hooks/use-settings";
import {
  filesToRequestAttachments,
  INTER_DEPT_ATTACHMENT_ACCEPT,
  type InterDeptRequest,
} from "@/lib/inter-dept-requests";
import { DEFAULT_SETTINGS } from "@/lib/settings";

export function DeliverInterDeptRequestDialog({
  open,
  request,
  actorUserId,
  onClose,
}: {
  open: boolean;
  request: InterDeptRequest;
  actorUserId: string;
  onClose: () => void;
}) {
  const deliver = useDeliverInterDeptRequest(actorUserId);
  const settingsQuery = useSettings();
  const [resultMessage, setResultMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const maxMb = Math.max(
    settingsQuery.data?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB,
    settingsQuery.data?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB,
  );

  const close = () => {
    if (deliver.isPending) return;
    setResultMessage("");
    setFiles([]);
    onClose();
  };

  const submit = async () => {
    if (!resultMessage.trim()) {
      toast.error("Add a result message");
      return;
    }
    try {
      const resultAttachments = await filesToRequestAttachments(files, maxMb);
      await deliver.mutateAsync({
        id: request.id,
        resultMessage: resultMessage.trim(),
        resultAttachments,
      });
      setResultMessage("");
      setFiles([]);
      onClose();
    } catch (error) {
      if (error instanceof Error && !deliver.isError) toast.error(error.message);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-labelledby="deliver-request-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.96, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2
                  id="deliver-request-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Send result
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500">{request.title}</p>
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
            <div className="space-y-4 p-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Result message</span>
                <textarea
                  rows={4}
                  value={resultMessage}
                  onChange={(event) => setResultMessage(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Summarize the work completed…"
                />
              </label>
              <div className="space-y-2">
                <span className="text-xs font-medium">Result files</span>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted/40 dark:border-border">
                  <Paperclip className="size-4" />
                  JPG, PNG, WEBP, or PDF (max {maxMb} MB)
                  <input
                    type="file"
                    accept={INTER_DEPT_ATTACHMENT_ACCEPT}
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files?.length) {
                        setFiles((prev) => [...prev, ...Array.from(event.target.files!)]);
                      }
                      event.target.value = "";
                    }}
                  />
                </label>
                {files.length > 0 && (
                  <ul className="space-y-1">
                    {files.map((file, index) => (
                      <li
                        key={`${file.name}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                          className="text-muted-foreground hover:text-rose-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-4">
              <button
                type="button"
                onClick={close}
                disabled={deliver.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={deliver.isPending}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {deliver.isPending ? "Sending…" : "Deliver to requester"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
