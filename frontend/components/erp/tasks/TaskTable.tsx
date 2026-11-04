"use client";

import { motion } from "framer-motion";
import { ChevronRight, ClipboardList } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { TaskStatusBadge } from "@/components/erp/tasks/TaskStatusBadge";
import {
  formatTaskDate,
  TASK_PRIORITY_LABELS,
  type TeamTask,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 8;
type SortKey = "title" | "dueDate" | "priority" | "status" | "assignee";

export function TaskTable({
  tasks,
  loading,
  error,
  showAssignee,
  emptyTitle,
  emptyHint,
  onOpen,
}: {
  tasks: TeamTask[];
  loading?: boolean;
  error?: boolean;
  showAssignee?: boolean;
  emptyTitle: string;
  emptyHint: string;
  onOpen: (task: TeamTask) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("dueDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tasks]);

  const sorted = useMemo(() => {
    const copy = [...tasks];
    copy.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "assignee") {
        return a.assignedTo.fullName.localeCompare(b.assignedTo.fullName) * dir;
      }
      if (sortKey === "title" || sortKey === "status" || sortKey === "priority") {
        return a[sortKey].localeCompare(b[sortKey]) * dir;
      }
      return String(a.dueDate).localeCompare(String(b.dueDate)) * dir;
    });
    return copy;
  }, [sortDir, sortKey, tasks]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "dueDate" ? "asc" : "asc");
    }
    setPage(1);
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-16 animate-pulse rounded-2xl bg-muted" />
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
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
        <ClipboardList className="mx-auto size-8 text-slate-400" />
        <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          {emptyTitle}
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">{emptyHint}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 md:block">
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-left">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
              <tr>
                <SortHead label="Task" active={sortKey === "title"} onClick={() => toggleSort("title")} />
                {showAssignee && (
                  <SortHead
                    label="Employee"
                    active={sortKey === "assignee"}
                    onClick={() => toggleSort("assignee")}
                  />
                )}
                <SortHead label="Due" active={sortKey === "dueDate"} onClick={() => toggleSort("dueDate")} />
                <SortHead
                  label="Priority"
                  active={sortKey === "priority"}
                  onClick={() => toggleSort("priority")}
                />
                <SortHead label="Status" active={sortKey === "status"} onClick={() => toggleSort("status")} />
                <th className="w-12 px-2 py-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(row)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpen(row);
                    }
                  }}
                  className="cursor-pointer border-b border-slate-100 last:border-0 transition-colors hover:bg-muted/60 dark:border-border/60 dark:hover:bg-muted/40"
                >
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    <span className="block">{row.title}</span>
                    {row.overdue && (
                      <span className="mt-1 inline-block font-sans text-[11px] text-rose-600 dark:text-rose-400">
                        Overdue
                      </span>
                    )}
                  </td>
                  {showAssignee && (
                    <td className="px-4 py-3">
                      {row.assignedTo.fullName}
                      {row.assignedTo.employeeId ? ` · ${row.assignedTo.employeeId}` : ""}
                    </td>
                  )}
                  <td className="px-4 py-3">{formatTaskDate(row.dueDate)}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={TASK_PRIORITY_LABELS[row.priority]} />
                  </td>
                  <td className="px-4 py-3">
                    <TaskStatusBadge status={row.status} />
                  </td>
                  <td className="px-2 py-3 text-right">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-transform hover:scale-[1.02] hover:bg-muted hover:text-navy active:scale-[0.98] dark:hover:text-gold"
                    >
                      View
                      <ChevronRight className="size-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <motion.button
            key={row.id}
            type="button"
            onClick={() => onOpen(row)}
            whileTap={{ scale: 0.99 }}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-colors hover:bg-muted/50 dark:border-border dark:bg-card/90 dark:hover:bg-muted/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {row.title}
                </p>
                <p className="mt-1 font-sans text-xs text-slate-500">
                  Due {formatTaskDate(row.dueDate)}
                  {showAssignee ? ` · ${row.assignedTo.fullName}` : ""}
                </p>
              </div>
              <TaskStatusBadge status={row.status} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusPill status={TASK_PRIORITY_LABELS[row.priority]} />
              {row.overdue && <StatusPill status="Overdue" />}
            </div>
          </motion.button>
        ))}
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="h-8 rounded-lg border bg-card px-3 text-xs disabled:opacity-50"
          >
            Previous
          </button>
          <span className="font-sans text-xs text-slate-500">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            className="h-8 rounded-lg border bg-card px-3 text-xs disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function SortHead({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <th className="px-4 py-3 font-medium">
      <button
        type="button"
        onClick={onClick}
        className={cn("hover:text-slate-800 dark:hover:text-slate-200", active && "text-slate-800 dark:text-slate-100")}
      >
        {label}
      </button>
    </th>
  );
}
