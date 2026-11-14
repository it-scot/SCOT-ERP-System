"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, ClipboardList } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { TaskAssigneesPreview } from "@/components/erp/tasks/TaskAssigneesList";
import { TaskStatusBadge } from "@/components/erp/tasks/TaskStatusBadge";
import {
  formatTaskDate,
  formatTaskDueRelative,
  resolveGroupAssignees,
  TASK_PRIORITY_ACCENT,
  TASK_PRIORITY_LABELS,
  type TeamTask,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const CARDS_PAGE_SIZE = 12;

export function MyTasksCards({
  tasks,
  loading,
  error,
  emptyTitle,
  emptyHint,
  onOpen,
}: {
  tasks: TeamTask[];
  loading?: boolean;
  error?: boolean;
  emptyTitle: string;
  emptyHint: string;
  onOpen: (task: TeamTask) => void;
}) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tasks]);

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
          Could not load tasks
        </p>
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70"
      >
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#071b3c]/10 to-[#224c94]/10 text-[#071b3c] dark:from-[#224c94]/30 dark:to-[#071b3c]/40 dark:text-slate-200">
          <ClipboardList className="size-7" />
        </span>
        <p className="mt-4 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          {emptyTitle}
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">{emptyHint}</p>
      </motion.div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(tasks.length / CARDS_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageTasks = tasks.slice(
    (currentPage - 1) * CARDS_PAGE_SIZE,
    currentPage * CARDS_PAGE_SIZE,
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {pageTasks.map((task, index) => (
            <MyTaskCard key={task.id} task={task} index={index} onOpen={onOpen} />
          ))}
        </AnimatePresence>
      </div>
      {pageCount > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200/80 pt-3 font-sans text-xs text-slate-500 dark:border-border dark:text-slate-400">
          <span>
            Page {currentPage} of {pageCount}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="h-8 rounded-lg border bg-card px-3 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              className="h-8 rounded-lg border bg-card px-3 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MyTaskCard({
  task,
  index,
  onOpen,
}: {
  task: TeamTask;
  index: number;
  onOpen: (task: TeamTask) => void;
}) {
  const relative = formatTaskDueRelative(task.dueDate);
  const assignees = resolveGroupAssignees(task);

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(index * 0.035, 0.28), duration: 0.28 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onOpen(task)}
      className={cn(
        "group border-l-[3px] rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md cursor-pointer dark:border-border dark:bg-card/90",
        TASK_PRIORITY_ACCENT[task.priority],
        task.overdue &&
          "border-rose-200/90 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/25",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {task.title}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            <CalendarClock className="size-3.5 shrink-0" />
            <span>{formatTaskDate(task.dueDate)}</span>
            {relative ? (
              <>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span
                  className={cn(
                    task.overdue && "font-medium text-rose-600 dark:text-rose-400",
                  )}
                >
                  {relative}
                </span>
              </>
            ) : null}
          </p>
        </div>
        <TaskStatusBadge status={task.status} className="shrink-0" />
      </div>

      <TaskAssigneesPreview assignees={assignees} className="mt-3" />

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-border/60">
        <StatusPill status={TASK_PRIORITY_LABELS[task.priority]} />
        {task.overdue && <StatusPill status="Overdue" />}
      </div>
    </motion.button>
  );
}
