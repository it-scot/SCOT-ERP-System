"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { TaskAttachmentsField } from "@/components/erp/tasks/TaskAttachmentsField";
import {
  useCreateInterDeptRequest,
  useInterDeptHods,
} from "@/hooks/use-inter-dept-requests";
import { useSettings } from "@/hooks/use-settings";
import {
  filesToRequestAttachments,
  INTER_DEPT_ATTACHMENT_ACCEPT,
  INTER_DEPT_ATTACHMENT_MAX,
} from "@/lib/inter-dept-requests";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type TaskPriority } from "@/lib/tasks";
import { formatStaffCardName } from "@/lib/users";
import { DatePicker } from "@/components/ui/date-picker";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function SendInterDeptRequestDialog({
  open,
  hodUserId,
  onClose,
}: {
  open: boolean;
  hodUserId: string;
  onClose: () => void;
}) {
  const create = useCreateInterDeptRequest();
  const hodsQuery = useInterDeptHods(open ? hodUserId : null);
  const settingsQuery = useSettings();
  const hods = useMemo(() => hodsQuery.data ?? [], [hodsQuery.data]);

  const [toHodId, setToHodId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [files, setFiles] = useState<File[]>([]);

  const maxMb = Math.max(
    settingsQuery.data?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB,
    settingsQuery.data?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB,
  );

  const reset = () => {
    setToHodId("");
    setTitle("");
    setDescription("");
    setDueDate("");
    setPriority("MEDIUM");
    setFiles([]);
  };

  const close = () => {
    if (create.isPending) return;
    reset();
    onClose();
  };

  const submit = async () => {
    if (!toHodId) {
      toast.error("Choose a target department HOD");
      return;
    }
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (!dueDate) {
      toast.error("Choose a due date");
      return;
    }
    try {
      const attachments = await filesToRequestAttachments(files, maxMb);
      await create.mutateAsync({
        fromHodId: hodUserId,
        toHodId,
        title: title.trim(),
        description: description.trim() || undefined,
        dueDate,
        priority,
        attachments,
      });
      reset();
      onClose();
    } catch (error) {
      if (error instanceof Error && !create.isError) toast.error(error.message);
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
            aria-labelledby="send-request-title"
            onMouseDown={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-border">
              <h2
                id="send-request-title"
                className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Send inter-department request
              </h2>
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
                <span className="text-xs font-medium">Target department / HOD</span>
                <select
                  value={toHodId}
                  onChange={(event) => setToHodId(event.target.value)}
                  className={field}
                >
                  <option value="">Select HOD</option>
                  {hods.map((hod) => (
                    <option key={hod.id} value={hod.id}>
                      {hod.department?.name ?? "Department"} · {formatStaffCardName(hod)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={field}
                  placeholder="What do you need?"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Due date</span>
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    className={field}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Priority</span>
                  <select
                    value={priority}
                    onChange={(event) => setPriority(event.target.value as TaskPriority)}
                    className={field}
                  >
                    {TASK_PRIORITIES.map((option) => (
                      <option key={option} value={option}>
                        {TASK_PRIORITY_LABELS[option]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Optional details…"
                />
              </label>

              <TaskAttachmentsField
                files={files}
                onChange={setFiles}
                maxMb={maxMb}
                maxFiles={INTER_DEPT_ATTACHMENT_MAX}
                accept={INTER_DEPT_ATTACHMENT_ACCEPT}
              />
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button
                type="button"
                onClick={close}
                disabled={create.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={create.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {create.isPending ? "Sending…" : "Send request"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
