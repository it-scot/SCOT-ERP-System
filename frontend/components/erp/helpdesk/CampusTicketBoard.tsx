"use client";

import { StatusPill } from "@/components/erp/StatusPill";
import { useTicketBoard } from "@/hooks/use-tickets";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_SOLVING_LABELS,
  TICKET_STATUS_LABELS,
  type TicketBoardItem,
} from "@/lib/tickets";
import type { Role } from "@/lib/users";

export function CampusTicketBoard({
  actorUserId,
  actorRole,
  isDi,
  onOpenOwn,
}: {
  actorUserId: string;
  actorRole: Role;
  isDi: boolean;
  onOpenOwn: (id: string) => void;
}) {
  const boardQuery = useTicketBoard(actorUserId, actorRole);
  const items = boardQuery.data ?? [];

  return (
    <section className="mb-6">
      <div className="mb-3">
        <h2 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
          Campus tickets being worked
        </h2>
        <p className="font-sans text-xs text-slate-500">
          Open and in-progress tickets across campus. Full chat is only for the opener and DI.
        </p>
      </div>
      {boardQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : boardQuery.isError ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load the campus ticket board.
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          No tickets are currently being worked.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <BoardCard
              key={item.id}
              item={item}
              canOpen={isDi || item.createdById === actorUserId}
              onOpen={() => onOpenOwn(item.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function BoardCard({
  item,
  canOpen,
  onOpen,
}: {
  item: TicketBoardItem;
  canOpen: boolean;
  onOpen: () => void;
}) {
  const className =
    "rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-slate-500">{item.ticketNo}</span>
        <StatusPill status={TICKET_STATUS_LABELS[item.status]} />
      </div>
      <p className="mt-2 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusPill status={TICKET_PRIORITY_LABELS[item.priority]} />
        {item.solvingType ? (
          <StatusPill status={TICKET_SOLVING_LABELS[item.solvingType]} />
        ) : (
          <span className="text-xs text-slate-500">Solving type unset</span>
        )}
        <span className="text-xs text-slate-500">{item.department}</span>
      </div>
    </>
  );

  if (!canOpen) {
    return <div className={className}>{body}</div>;
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${className} transition-all hover:scale-[1.01] hover:shadow-md active:scale-[0.99]`}
    >
      {body}
    </button>
  );
}
