"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { TaskAttachmentsField } from "@/components/erp/tasks/TaskAttachmentsField";
import { useDeliverInterDeptRequest } from "@/hooks/use-inter-dept-requests";
import { useSettings } from "@/hooks/use-settings";
import {
  filesToRequestAttachments,
  INTER_DEPT_ATTACHMENT_ACCEPT,
  INTER_DEPT_ATTACHMENT_MAX,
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
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="deliver-request-title"
            onMouseDown={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-border">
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
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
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
              <TaskAttachmentsField
                files={files}
                onChange={setFiles}
                maxMb={maxMb}
                maxFiles={INTER_DEPT_ATTACHMENT_MAX}
                accept={INTER_DEPT_ATTACHMENT_ACCEPT}
                hint={`Result files · JPG, PNG, WEBP, or PDF (max ${maxMb} MB each · up to ${INTER_DEPT_ATTACHMENT_MAX})`}
              />
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={close}
                disabled={deliver.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={deliver.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {deliver.isPending ? "Sending…" : "Deliver to requester"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
