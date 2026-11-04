"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TicketCard } from "@/components/erp/helpdesk/TicketCard";
import { TicketDrawer } from "@/components/erp/helpdesk/TicketDrawer";
import { useTickets } from "@/hooks/use-tickets";
import { isDiQueueStatus, type TicketListItem } from "@/lib/tickets";

export function DiTicketQueue({ actorUserId }: { actorUserId: string }) {
  const ticketsQuery = useTickets({
    actorUserId,
    actorRole: "DI",
    sort: "queueNumber",
  });
  const [selected, setSelected] = useState<TicketListItem | null>(null);

  const queue = useMemo(() => {
    const tickets = ticketsQuery.data ?? [];
    return tickets
      .filter((ticket) => isDiQueueStatus(ticket.status))
      .sort((a, b) => {
        const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
        const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
        if (aNum !== bNum) return aNum - bNum;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      })
      .slice(0, 6);
  }, [ticketsQuery.data]);

  const selectedLive = selected
    ? (ticketsQuery.data ?? []).find((ticket) => ticket.id === selected.id) ?? selected
    : null;
  const unreadTotal = queue.reduce((sum, ticket) => sum + (ticket.unreadCount ?? 0), 0);

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
            IT ticket queue
          </h2>
          <p className="font-sans text-xs text-slate-500">
            {unreadTotal > 0
              ? `${unreadTotal} unread ${unreadTotal === 1 ? "message" : "messages"} across open tickets`
              : "Open, in-progress, and reopened tickets"}
          </p>
        </div>
        <Link
          href="/helpdesk"
          className="text-xs font-medium text-steel hover:underline dark:text-primary"
        >
          View all
        </Link>
      </div>

      {ticketsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : ticketsQuery.isError ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load the ticket queue.
        </p>
      ) : queue.length === 0 ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          No open tickets in the queue.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {queue.map((ticket, index) => (
            <motion.div
              key={ticket.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: index * 0.04 }}
            >
              <TicketCard ticket={ticket} isDi onOpen={setSelected} />
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {selectedLive && (
          <TicketDrawer
            key={selectedLive.id}
            ticket={selectedLive}
            actorUserId={actorUserId}
            actorRole="DI"
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
