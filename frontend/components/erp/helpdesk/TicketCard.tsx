"use client";

import { StatusPill } from "@/components/erp/StatusPill";
import { QueueBadge } from "@/components/erp/helpdesk/QueueBadge";
import { UnreadBadge } from "@/components/erp/helpdesk/UnreadBadge";
import {
  formatAssignees,
  formatQueuePosition,
  previewTicketMessage,
  raiserDepartment,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_SOLVING_LABELS,
  TICKET_STATUS_LABELS,
  type TicketListItem,
} from "@/lib/tickets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

export function TicketCard({
  ticket,
  isDi,
  onOpen,
}: {
  ticket: TicketListItem;
  isDi?: boolean;
  onOpen: (ticket: TicketListItem) => void;
}) {
  const unread = ticket.unreadCount ?? 0;
  const solving = ticket.solvingType ? TICKET_SOLVING_LABELS[ticket.solvingType] : null;
  return (
    <button
      type="button"
      onClick={() => onOpen(ticket)}
      className={cn(
        "w-full rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-all duration-300 hover:scale-[1.01] hover:shadow-md active:scale-[0.99] dark:border-border dark:bg-card/90",
        unread > 0 && "border-gold/50 bg-amber-50/70 dark:border-gold/40 dark:bg-gold/10",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-slate-500">
          {ticket.ticketNo}
          <QueueBadge queueNumber={ticket.queueNumber} size="sm" />
          <UnreadBadge count={unread} />
        </span>
        <StatusPill status={TICKET_STATUS_LABELS[ticket.status]} />
      </div>
      <p className="mt-2 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
        {ticket.title}
      </p>
      <p className="mt-1 line-clamp-2 font-sans text-xs text-slate-500 dark:text-slate-400">
        {ticket.lastMessage
          ? `${ticket.lastMessage.senderName}: ${previewTicketMessage(ticket.lastMessage.body)}`
          : "No messages yet"}
      </p>
      {!isDi && formatQueuePosition(ticket) && (
        <p className="mt-2 font-sans text-[11px] font-medium text-steel dark:text-primary">
          {formatQueuePosition(ticket)}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isDi && <StatusPill status={TICKET_PRIORITY_LABELS[ticket.priority]} />}
        {solving && <StatusPill status={solving} />}
        <span className="text-xs text-slate-500">{raiserDepartment(ticket)}</span>
        <span className="text-xs text-slate-500">{TICKET_CATEGORY_LABELS[ticket.category]}</span>
        {isDi && (
          <span className="text-xs text-slate-500">{formatStaffCardName(ticket.createdBy)}</span>
        )}
      </div>
      {ticket.status === "RESOLVED" && (
        <p className="mt-2 font-sans text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {isDi ? "Waiting for opener feedback" : "Feedback needed"}
        </p>
      )}
      <p className="mt-2 font-sans text-[11px] text-slate-500">
        Assigned: {formatAssignees(ticket.assignees)}
      </p>
    </button>
  );
}
