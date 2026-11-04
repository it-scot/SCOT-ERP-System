"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Paperclip, UploadCloud, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useSettings } from "@/hooks/use-settings";
import { useCreateTask } from "@/hooks/use-tasks";
import { useUsers } from "@/hooks/use-users";
import { assertTicketAttachmentFile, TICKET_ATTACHMENT_ACCEPT } from "@/lib/files";
import { cvFileToDataUrl } from "@/lib/profile";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type TaskPriority } from "@/lib/tasks";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function AssignTaskDialog({
  open,
  hodUserId,
  departmentId,
  onClose,
}: {
  open: boolean;
  hodUserId: string;
  departmentId: string | null;
  onClose: () => void;
}) {
  const createTask = useCreateTask();
  const settingsQuery = useSettings();
  const teamQuery = useUsers(departmentId ? { departmentId } : undefined);
  const team = useMemo(
    () =>
      (teamQuery.data ?? []).filter(
        (user) =>
          user.id !== hodUserId &&
          user.status !== "RESIGNED" &&
          user.status !== "TERMINATED",
      ),
    [hodUserId, teamQuery.data],
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);

  const reset = () => {
    setTitle("");
    setDescription("");
    setAssignedToId("");
    setDueDate("");
    setPriority("MEDIUM");
    setFiles([]);
  };

  const close = () => {
    if (createTask.isPending) return;
    reset();
    onClose();
  };

  const addFiles = (incoming: FileList | File[]) => {
    const next = Array.from(incoming);
    setFiles((current) => {
      const merged = [...current];
      for (const file of next) {
        if (merged.length >= 5) break;
        if (!merged.some((row) => row.name === file.name && row.size === file.size)) {
          merged.push(file);
        }
      }
      return merged;
    });
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (!assignedToId) {
      toast.error("Choose an employee");
      return;
    }
    if (!dueDate) {
      toast.error("Choose a due date");
      return;
    }

    const maxMb = Math.max(
      settingsQuery.data?.maxPhotoSizeMB ?? 2,
      settingsQuery.data?.maxDocumentSizeMB ?? 5,
    );
    const attachments: Array<{ url: string; fileName: string }> = [];
    try {
      for (const file of files) {
        assertTicketAttachmentFile(file, maxMb);
        attachments.push({
          url: await cvFileToDataUrl(file),
          fileName: file.name,
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not attach files");
      return;
    }

    try {
      await createTask.mutateAsync({
        title: title.trim(),
        description: description.trim() || undefined,
        assignedToId,
        assignedById: hodUserId,
        dueDate,
        priority,
        attachments: attachments.length ? attachments : undefined,
      });
      reset();
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-end bg-navy/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-task-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.96, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b bg-card/95 px-5 py-4 backdrop-blur-md sm:px-6">
              <div>
                <h2
                  id="assign-task-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Assign task
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  Create a task for someone in your department.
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

            <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Employee</span>
                <select
                  value={assignedToId}
                  onChange={(event) => setAssignedToId(event.target.value)}
                  className={field}
                >
                  <option value="">Select a team member</option>
                  {team.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.fullName}
                      {user.employeeId ? ` · ${user.employeeId}` : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Prepare lab safety briefing slides"
                  className={field}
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
                  placeholder="What should be done, and any notes."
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
                  if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  drag ? "border-steel bg-accent" : "hover:bg-muted/60"
                }`}
              >
                <UploadCloud className="size-6 text-steel dark:text-primary" />
                <span className="text-sm font-medium">Drop files, or click to upload</span>
                <span className="text-[11px] text-muted-foreground">
                  JPG, PNG, WEBP, PDF · up to 5 files
                </span>
                <input
                  type="file"
                  multiple
                  accept={TICKET_ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files?.length) addFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>

              {files.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {files.map((file) => (
                    <span
                      key={`${file.name}-${file.size}`}
                      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs"
                    >
                      <Paperclip className="size-3" />
                      {file.name}
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((current) => current.filter((row) => row !== file))
                        }
                        className="ml-1 hover:text-rose-600"
                        aria-label={`Remove ${file.name}`}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={close}
                disabled={createTask.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={createTask.isPending}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:bg-primary"
              >
                {createTask.isPending ? "Assigning…" : "Assign task"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
