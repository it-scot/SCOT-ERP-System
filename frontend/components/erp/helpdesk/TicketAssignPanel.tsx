"use client";

import { useMemo } from "react";
import { useSubmitGuard } from "@/components/erp/WriteButton";
import { useAssignTicket, useAvailableTicketStaff } from "@/hooks/use-tickets";
import { formatStaffCardName, type Role } from "@/lib/users";
import { cn } from "@/lib/utils";

export function TicketAssignPanel({
  ticketId,
  actorUserId,
  actorRole,
  disabled,
}: {
  ticketId: string;
  actorUserId: string;
  actorRole: Role;
  disabled?: boolean;
}) {
  const staffQuery = useAvailableTicketStaff(actorUserId, actorRole, ticketId);
  const assign = useAssignTicket(actorUserId);
  const guard = useSubmitGuard(assign.isPending);
  const assigned = staffQuery.data?.assigned ?? [];
  const available = staffQuery.data?.available ?? [];
  const options = useMemo(() => [...assigned, ...available], [assigned, available]);
  const selected = new Set(assigned.map((person) => person.id));

  const toggle = (userId: string) => {
    if (disabled) return;
    const next = selected.has(userId)
      ? assigned.filter((person) => person.id !== userId).map((person) => person.id)
      : [...assigned.map((person) => person.id), userId];
    void guard.run(() => {
      assign.mutate({
        id: ticketId,
        assigneeIds: next,
        actorUserId,
        actorRole,
      });
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
      <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Assign DI staff</p>
      <p className="mt-0.5 font-sans text-[11px] text-slate-500">
        Only Digital Infrastructure staff who are free of other open tickets.
      </p>
      {staffQuery.isLoading ? (
        <div className="mt-3 h-16 animate-pulse rounded-xl bg-muted" />
      ) : options.length === 0 ? (
        <p className="mt-3 font-sans text-xs text-slate-500">No DI technicians are available right now.</p>
      ) : (
        <div className="mt-3 grid gap-2">
          {options.map((person) => {
            const checked = selected.has(person.id);
            return (
              <label
                key={person.id}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm transition-all",
                  checked
                    ? "border-gold bg-amber-50/80 dark:border-gold/40 dark:bg-gold/10"
                    : "border-slate-200/80 bg-white/80 dark:border-border dark:bg-card",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              >
                <span>
                  <span className="block font-medium text-slate-800 dark:text-slate-100">{formatStaffCardName(person)}</span>
                  <span className="block text-[11px] text-slate-500">
                    {person.employeeId ? `Staff ${person.employeeId}` : person.email}
                    {checked ? " · assigned" : " · available"}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled || guard.pending}
                  onChange={() => toggle(person.id)}
                  className="size-4 accent-[#224c94]"
                />
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
