"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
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
            aria-labelledby="edit-task-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.96, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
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
            <div className="space-y-4 p-5">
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
            <div className="flex justify-end gap-2 border-t px-5 py-4">
              <button
                type="button"
                onClick={close}
                disabled={updateTask.isPending}
                className="h-9 rounded-lg border px-4 text-sm hover:bg-muted disabled:opacity-60"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={updateTask.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
              >
                {updateTask.isPending ? "Saving…" : "Save changes"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
