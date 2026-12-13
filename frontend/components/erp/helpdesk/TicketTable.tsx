"use client";

import { motion } from "framer-motion";
import { LifeBuoy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { QueueBadge } from "@/components/erp/helpdesk/QueueBadge";
import { TicketCard } from "@/components/erp/helpdesk/TicketCard";
import { UnreadBadge } from "@/components/erp/helpdesk/UnreadBadge";
import {
  formatAssignees,
  formatQueuePosition,
  formatTicketDate,
  isDiQueueStatus,
  previewTicketMessage,
  raiserDepartment,
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_SOLVING_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  type TicketListItem,
  type TicketPriority,
} from "@/lib/tickets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 8;

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

export function TicketTable({
  tickets,
  loading,
  error,
  isDi,
  onOpen,
}: {
  tickets: TicketListItem[];
  loading: boolean;
  error: boolean;
  isDi: boolean;
  onOpen: (ticket: TicketListItem) => void;
}) {
  const [status, setStatus] = useState<string>(isDi ? "QUEUE" : "ALL");
  const [priority, setPriority] = useState<string>("ALL");
  const [category, setCategory] = useState<string>("ALL");
  const [sort, setSort] = useState<"priority" | "createdAt" | "queueNumber">("queueNumber");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setStatus(isDi ? "QUEUE" : "ALL");
    setSort("queueNumber");
    setPage(1);
  }, [isDi]);

  const filtered = useMemo(() => {
    return tickets.filter((ticket) => {
      if (status === "QUEUE" && !isDiQueueStatus(ticket.status)) {
        return false;
      }
      if (status !== "ALL" && status !== "QUEUE" && ticket.status !== status) return false;
      if (isDi && priority !== "ALL" && ticket.priority !== priority) return false;
      if (category !== "ALL" && ticket.category !== category) return false;
      return true;
    });
  }, [category, isDi, priority, status, tickets]);

  const sorted = useMemo(() => {
    const rank: Record<TicketPriority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return [...filtered].sort((a, b) => {
      if (sort === "createdAt") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sort === "priority") {
        const byPriority = rank[a.priority] - rank[b.priority];
        if (byPriority !== 0) return byPriority;
      }
      const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
      const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className={field}
          aria-label="Filter by status"
        >
          {isDi && <option value="QUEUE">Queue (open, in progress, reopened)</option>}
          <option value="ALL">All statuses</option>
          {TICKET_STATUSES.map((option) => (
            <option key={option} value={option}>
              {TICKET_STATUS_LABELS[option]}
            </option>
          ))}
        </select>
        {isDi && (
          <select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setPage(1);
            }}
            className={field}
            aria-label="Filter by priority"
          >
            <option value="ALL">All priorities</option>
            {TICKET_PRIORITIES.map((option) => (
              <option key={option} value={option}>
                {TICKET_PRIORITY_LABELS[option]}
              </option>
            ))}
          </select>
        )}
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setPage(1);
          }}
          className={field}
          aria-label="Filter by category"
        >
          <option value="ALL">All categories</option>
          {TICKET_CATEGORIES.map((option) => (
            <option key={option} value={option}>
              {TICKET_CATEGORY_LABELS[option]}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as "priority" | "createdAt" | "queueNumber")}
          className={cn(field, "ml-auto")}
          aria-label="Sort tickets"
        >
          <option value="queueNumber">Sort by queue number</option>
          {isDi && <option value="priority">Sort by priority</option>}
          <option value="createdAt">Sort by created date</option>
        </select>
      </div>

      {loading ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : error ? (
        <p className="p-6 font-sans text-sm text-rose-700 dark:text-rose-300">Could not load tickets.</p>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-navy text-gold shadow-sm">
            <LifeBuoy className="size-7" />
          </span>
          <p className="font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">No tickets yet</p>
          <p className="max-w-sm font-sans text-xs text-slate-500">
            {isDi
              ? "The campus queue is clear. New tickets will appear here in number order after 6:00 AM reset."
              : "Raise a ticket when something needs Digital Infrastructure. You will get a queue number right away."}
          </p>
        </div>
      ) : (
        <>
          <div className={cn("hidden overflow-x-auto", !isDi && "md:block")}>
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Queue</th>
                  <th className="px-4 py-3 font-medium">Ticket</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  {isDi && <th className="px-4 py-3 font-medium">Opened by</th>}
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  {isDi && <th className="px-4 py-3 font-medium">Priority</th>}
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((ticket, index) => (
                  <motion.tr
                    key={ticket.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: index * 0.035 }}
                    onClick={() => onOpen(ticket)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onOpen(ticket);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    className={cn(
                      "cursor-pointer border-b border-slate-100 last:border-0 transition-colors hover:bg-muted/60 dark:border-border dark:hover:bg-muted/40",
                      ticket.unreadCount > 0 && "bg-amber-50/50 dark:bg-gold/5",
                    )}
                  >
                    <td className="px-4 py-3">
                      {ticket.queueNumber != null ? (
                        <div className="space-y-0.5">
                          <QueueBadge queueNumber={ticket.queueNumber} size="sm" />
                          {!isDi && (
                            <p className="font-sans text-[10px] text-slate-500">
                              {ticket.ticketsAhead === 0
                                ? "You are next"
                                : `${ticket.ticketsAhead} ahead`}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="font-sans text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{ticket.ticketNo}</span>
                        <UnreadBadge count={ticket.unreadCount} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <span className="min-w-0 truncate">{ticket.title}</span>
                        {isDi && <UnreadBadge count={ticket.unreadCount} />}
                      </p>
                      <p className="mt-0.5 line-clamp-1 font-sans text-xs text-slate-500">
                        {ticket.lastMessage
                          ? `${ticket.lastMessage.senderName}: ${previewTicketMessage(ticket.lastMessage.body)}`
                          : "No messages yet"}
                      </p>
                      <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                        {ticket.solvingType ? TICKET_SOLVING_LABELS[ticket.solvingType] : "Solving type unset"}
                        {" · "}
                        {formatAssignees(ticket.assignees)}
                      </p>
                      {!isDi && formatQueuePosition(ticket) && (
                        <p className="mt-0.5 font-sans text-[11px] text-steel dark:text-primary">
                          {formatQueuePosition(ticket)}
                        </p>
                      )}
                    </td>
                    {isDi && <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{formatStaffCardName(ticket.createdBy)}</td>}
                    <td className="px-4 py-3 text-xs text-slate-500">{raiserDepartment(ticket)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{TICKET_CATEGORY_LABELS[ticket.category]}</td>
                    {isDi && (
                      <td className="px-4 py-3">
                        <StatusPill status={TICKET_PRIORITY_LABELS[ticket.priority]} />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <StatusPill status={TICKET_STATUS_LABELS[ticket.status]} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatTicketDate(ticket.createdAt)}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={cn("grid gap-3 p-4", isDi ? "sm:grid-cols-2" : "md:hidden")}>
            {rows.map((ticket, index) => (
              <motion.div
                key={ticket.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: index * 0.04 }}
              >
                <TicketCard ticket={ticket} isDi={isDi} onOpen={onOpen} />
              </motion.div>
            ))}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-4 py-3 dark:border-border">
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{sorted.length} tickets</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="h-8 rounded-lg border px-3 text-xs disabled:opacity-40 dark:border-border"
          >
            Previous
          </button>
          <span className="font-sans text-xs text-slate-500">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((value) => value + 1)}
            className="h-8 rounded-lg border px-3 text-xs disabled:opacity-40 dark:border-border"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
