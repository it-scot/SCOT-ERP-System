"use client";

import { AnimatePresence } from "framer-motion";
import { LifeBuoy, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { CampusTicketBoard } from "@/components/erp/helpdesk/CampusTicketBoard";
import { RaiseTicketDialog } from "@/components/erp/helpdesk/RaiseTicketDialog";
import { TicketDrawer } from "@/components/erp/helpdesk/TicketDrawer";
import { TicketTable } from "@/components/erp/helpdesk/TicketTable";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useTickets } from "@/hooks/use-tickets";
import { canRaiseTicket, type TicketListItem } from "@/lib/tickets";
import type { Role } from "@/lib/users";

export function HelpdeskWorkspace() {
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const isDi = view === "DI";
  const actorRole: Role = isDi ? "DI" : (actor.user?.role ?? view);
  const canRaise = canRaiseTicket(actorRole) && !isDi;
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [selected, setSelected] = useState<TicketListItem | null>(null);

  const filters = useMemo(
    () =>
      actorUserId
        ? {
            actorUserId,
            actorRole,
            sort: isDi ? ("priority" as const) : ("createdAt" as const),
          }
        : null,
    [actorRole, actorUserId, isDi],
  );

  const ticketsQuery = useTickets(filters);
  const tickets = ticketsQuery.data ?? [];
  const selectedLive = selected
    ? tickets.find((ticket) => ticket.id === selected.id) ?? selected
    : null;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={isDi ? "Digital Infrastructure" : "Support"}
        title={isDi ? "IT ticket queue" : "IT Helpdesk"}
      >
        {canRaise && actorUserId && (
          <button
            type="button"
            onClick={() => setRaiseOpen(true)}
            className="flex h-9 items-center gap-2 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="size-4" /> Raise ticket
          </button>
        )}
      </PageHeader>

      <p className="mb-5 flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
        <LifeBuoy className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
        {isDi
          ? "Work the campus queue, assign staff, and mark tickets Resolved. The opener then confirms to close or reopen."
          : "Open a ticket for Network, Hardware, Software, Account, or other campus IT issues. After DI marks it Resolved, confirm whether the issue is fixed."}
      </p>

      {!actorUserId && actor.query.isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      ) : !actorUserId ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          Sign-in identity is still loading. Use the dashboard switcher if this persists.
        </p>
      ) : (
        <>
          <CampusTicketBoard
            actorUserId={actorUserId}
            actorRole={actorRole}
            isDi={isDi}
            onOpenOwn={(id) => {
              const match = tickets.find((ticket) => ticket.id === id);
              if (match) {
                setSelected(match);
                return;
              }
              if (isDi) {
                ticketsQuery.refetch().then((result) => {
                  const next = (result.data ?? []).find((ticket) => ticket.id === id);
                  if (next) setSelected(next);
                });
              }
            }}
          />
          <TicketTable
            tickets={tickets}
            loading={ticketsQuery.isLoading}
            error={ticketsQuery.isError}
            isDi={isDi}
            onOpen={setSelected}
          />
        </>
      )}

      {canRaise && actorUserId && (
        <RaiseTicketDialog
          open={raiseOpen}
          actorUserId={actorUserId}
          actorRole={actorRole}
          onClose={() => setRaiseOpen(false)}
        />
      )}

      <AnimatePresence>
        {selectedLive && actorUserId && (
          <TicketDrawer
            key={selectedLive.id}
            ticket={selectedLive}
            actorUserId={actorUserId}
            actorRole={actorRole}
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
