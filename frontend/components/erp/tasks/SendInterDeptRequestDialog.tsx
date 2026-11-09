"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Paperclip, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  useCreateInterDeptRequest,
  useInterDeptHods,
} from "@/hooks/use-inter-dept-requests";
import { useSettings } from "@/hooks/use-settings";
import {
  filesToRequestAttachments,
  INTER_DEPT_ATTACHMENT_ACCEPT,
} from "@/lib/inter-dept-requests";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type TaskPriority } from "@/lib/tasks";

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
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-labelledby="send-request-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.96, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-5 py-4">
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

            <div className="space-y-4 p-5">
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
                      {hod.department?.name ?? "Department"} · {hod.fullName}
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
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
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

              <div className="space-y-2">
                <span className="text-xs font-medium">Attachments</span>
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
                          aria-label="Remove file"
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
                disabled={create.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={create.isPending}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {create.isPending ? "Sending…" : "Send request"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
