"use client";

import { LifeBuoy, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { RaiseTicketDialog } from "@/components/erp/helpdesk/RaiseTicketDialog";
import { TicketDrawer } from "@/components/erp/helpdesk/TicketDrawer";
import { TicketTable } from "@/components/erp/helpdesk/TicketTable";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useTicket, useTicketsPage } from "@/hooks/use-tickets";
import { canRaiseTicket, type TicketListItem } from "@/lib/tickets";
import type { Role } from "@/lib/users";

export function HelpdeskWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const isDi = view === "DI";
  const actorRole: Role = isDi ? "DI" : (actor.user?.role ?? view);
  const canRaise = canRaiseTicket(actorRole) && !isDi;
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [selected, setSelected] = useState<TicketListItem | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  // Clear selected ticket drawer when switching dashboard actors so another user's ticket never leaks.
  useEffect(() => {
    setSelected(null);
    setPage(1);
  }, [actorUserId]);

  const linkedId = searchParams.get("ticket");
  const wantFeedback = searchParams.get("feedback") === "1";
  const feedbackNonce = searchParams.get("focus");

  const filters = useMemo(
    () =>
      actorUserId
        ? {
            actorUserId,
            actorRole,
            sort: "queueNumber" as const,
            page,
            limit: PAGE_SIZE,
          }
        : null,
    [actorRole, actorUserId, page],
  );

  const ticketsQuery = useTicketsPage(filters);
  const tickets = ticketsQuery.data?.items ?? [];
  const totalTickets = ticketsQuery.data?.total ?? tickets.length;
  const pageCount = Math.max(1, ticketsQuery.data?.pageCount ?? 1);
  const currentPage = Math.min(page, pageCount);
  const listed = linkedId ? tickets.find((ticket) => ticket.id === linkedId) : undefined;
  const linkedQuery = useTicket(
    linkedId && !listed && !ticketsQuery.isLoading ? linkedId : null,
    actorUserId,
    actorRole,
  );

  useEffect(() => {
    if (!linkedId) return;
    if (listed) {
      setSelected(listed);
      return;
    }
    if (ticketsQuery.isLoading) return;
    if (linkedQuery.data) {
      setSelected(linkedQuery.data);
      return;
    }
    if (linkedQuery.isError) {
      toast.error("That ticket is not available on this dashboard.");
      router.replace("/helpdesk");
    }
  }, [
    linkedId,
    listed,
    ticketsQuery.isLoading,
    linkedQuery.data,
    linkedQuery.isError,
    feedbackNonce,
    router,
  ]);

  const selectedLive = selected
    ? tickets.find((ticket) => ticket.id === selected.id) ?? selected
    : null;

  const closeTicket = () => {
    setSelected(null);
    if (linkedId) router.replace("/helpdesk");
  };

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
            className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="size-4" /> Raise ticket
          </button>
        )}
      </PageHeader>

      <p className="mb-5 flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
        <LifeBuoy className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
        {isDi
          ? "Work the campus queue in number order, set priority, assign staff, and mark tickets Resolved. The opener then confirms to close or reopen."
          : "Open a ticket for Network, Hardware, Software, Account, or other campus IT issues. You will see your queue number and live progress. After DI marks it Resolved, confirm whether the issue is fixed."}
      </p>

      {!actorUserId && actor.query.isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      ) : !actorUserId ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          Sign-in identity is still loading. Use the dashboard switcher if this persists.
        </p>
      ) : (
        <>
          <TicketTable
            tickets={tickets}
            loading={ticketsQuery.isLoading}
            error={ticketsQuery.isError}
            isDi={isDi}
            onOpen={(ticket) => {
              setSelected(ticket);
              if (linkedId) router.replace("/helpdesk");
            }}
          />
          {pageCount > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 text-xs text-slate-600 dark:border-border dark:bg-card/90 dark:text-slate-300">
              <span>
                Page {currentPage} of {pageCount} ({totalTickets} tickets)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-outline h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  className="btn-outline h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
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

      {actorUserId && (
        <TicketDrawer
          ticket={selectedLive}
          actorUserId={actorUserId}
          actorRole={actorRole}
          forceFeedback={wantFeedback}
          feedbackNonce={feedbackNonce}
          onClose={closeTicket}
        />
      )}
    </div>
  );
}
