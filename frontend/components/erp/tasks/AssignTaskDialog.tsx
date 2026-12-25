"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { EmployeeMultiSelect } from "@/components/erp/tasks/EmployeeMultiSelect";
import { TaskAttachmentsField } from "@/components/erp/tasks/TaskAttachmentsField";
import { useCreateTask } from "@/hooks/use-tasks";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  filesToTaskAttachments,
  TASK_ATTACHMENT_ACCEPT,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type TaskPriority,
} from "@/lib/tasks";
import { DatePicker } from "@/components/ui/date-picker";
import { isInactiveStaff } from "@/lib/users";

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
        (user) => user.id !== hodUserId && !isInactiveStaff(user),
      ),
    [hodUserId, teamQuery.data],
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);

  const maxMb = Math.max(
    settingsQuery.data?.maxPhotoSizeMB ?? DEFAULT_SETTINGS.maxPhotoSizeMB,
    settingsQuery.data?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB,
  );

  const reset = () => {
    setTitle("");
    setDescription("");
    setDueDate("");
    setPriority("MEDIUM");
    setAssignedToIds([]);
    setFiles([]);
  };

  const close = () => {
    if (createTask.isPending) return;
    reset();
    onClose();
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (assignedToIds.length === 0) {
      toast.error("Select at least one employee");
      return;
    }
    if (!dueDate) {
      toast.error("Choose a due date");
      return;
    }

    try {
      const attachments = await filesToTaskAttachments(files, maxMb);
      await createTask.mutateAsync({
        title: title.trim(),
        description: description.trim() || undefined,
        dueDate,
        priority,
        assignedToIds,
        assignedById: hodUserId,
        attachments,
      });
      reset();
      onClose();
    } catch (error) {
      if (error instanceof Error && !createTask.isError) {
        toast.error(error.message);
      }
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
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
            aria-modal="true"
            aria-labelledby="assign-task-title"
            onMouseDown={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:border-border"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-border">
              <h2
                id="assign-task-title"
                className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Assign task
              </h2>
              <button
                type="button"
                onClick={close}
                className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-muted hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="What needs to be done?"
                  className={field}
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assign to
                </span>
                <EmployeeMultiSelect
                  options={team.map((user) => ({
                    id: user.id,
                    fullName: user.fullName,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    employeeId: user.employeeId,
                  }))}
                  value={assignedToIds}
                  onChange={setAssignedToIds}
                  loading={teamQuery.isLoading}
                  placeholder="Select one or more employees"
                />
                {assignedToIds.length > 1 ? (
                  <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                    Creates a separate task for each selected employee.
                  </p>
                ) : null}
              </div>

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
                  placeholder="Optional details…"
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>

              <TaskAttachmentsField
                files={files}
                onChange={setFiles}
                maxMb={maxMb}
                accept={TASK_ATTACHMENT_ACCEPT}
              />
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200/80 bg-muted/40 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-border sm:flex-row sm:justify-end sm:gap-2 sm:pb-3">
              <button
                type="button"
                onClick={close}
                disabled={createTask.isPending}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-input bg-card px-4 text-sm font-medium hover:bg-muted disabled:opacity-60 sm:h-9 sm:w-auto sm:rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={createTask.isPending}
                onClick={() => submit()}
                className="btn-primary inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-medium disabled:opacity-60 sm:h-9 sm:w-auto sm:rounded-lg cursor-pointer"
              >
                {createTask.isPending
                  ? "Assigning…"
                  : assignedToIds.length > 1
                    ? `Assign ${assignedToIds.length} tasks`
                    : "Assign task"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
