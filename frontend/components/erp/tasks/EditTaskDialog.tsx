"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useUpdateTask } from "@/hooks/use-tasks";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type TaskPriority,
  type TeamTask,
} from "@/lib/tasks";
import { DatePicker } from "@/components/ui/date-picker";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function EditTaskDialog({
  open,
  task,
  actorUserId,
  onClose,
}: {
  open: boolean;
  task: TeamTask;
  actorUserId: string;
  onClose: () => void;
}) {
  const updateTask = useUpdateTask(actorUserId);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate.slice(0, 10));
  const [priority, setPriority] = useState<TaskPriority>(task.priority);

  useEffect(() => {
    if (!open) return;
    setTitle(task.title);
    setDescription(task.description ?? "");
    setDueDate(task.dueDate.slice(0, 10));
    setPriority(task.priority);
  }, [open, task]);

  const close = () => {
    if (updateTask.isPending) return;
    onClose();
  };

  const submit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }
    if (!dueDate) {
      toast.error("Choose a due date");
      return;
    }
    try {
      await updateTask.mutateAsync({
        id: task.id,
        payload: {
          title: title.trim(),
          description: description.trim() || null,
          dueDate,
          priority,
        },
      });
      onClose();
    } catch {
      // toast handled by mutation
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
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-task-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl dark:border-border"
          >
            <MobileSheetHandle />
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2
                id="edit-task-title"
                className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Edit task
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
                <span className="text-xs font-medium">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={field}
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
                />
              </label>
            </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200/80 bg-muted/40 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-border sm:flex-row sm:justify-end sm:gap-2 sm:pb-3">
              <button
                type="button"
                onClick={close}
                disabled={updateTask.isPending}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-input bg-card px-4 text-sm font-medium hover:bg-muted disabled:opacity-60 sm:h-9 sm:w-auto sm:rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={updateTask.isPending}
                onClick={() => submit()}
                className="btn-primary inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-medium disabled:opacity-60 sm:h-9 sm:w-auto sm:rounded-lg cursor-pointer"
              >
                {updateTask.isPending ? "Saving…" : "Save changes"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
