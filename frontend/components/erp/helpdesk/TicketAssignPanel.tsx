"use client";

import { useEffect, useMemo, useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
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
  const assigned = staffQuery.data?.assigned ?? [];
  const available = staffQuery.data?.available ?? [];
  const options = useMemo(() => [...assigned, ...available], [assigned, available]);
  const serverIds = useMemo(() => assigned.map((person) => person.id), [assigned]);
  const serverKey = useMemo(() => [...serverIds].sort().join(","), [serverIds]);
  const serverSet = useMemo(() => new Set(serverIds), [serverIds]);

  const [selectedIds, setSelectedIds] = useState<string[]>(serverIds);

  useEffect(() => {
    setSelectedIds(serverIds);
  }, [ticketId, serverKey]);

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const hasChanges = useMemo(() => {
    const draftKey = [...selectedIds].sort().join(",");
    return draftKey !== serverKey;
  }, [selectedIds, serverKey]);

  const toggle = (userId: string) => {
    if (disabled || assign.isPending) return;
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSave = () => {
    if (disabled || !hasChanges || assign.isPending) return;
    assign.mutate({
      id: ticketId,
      assigneeIds: selectedIds,
      actorUserId,
      actorRole,
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Assign DI staff</p>
          <p className="mt-0.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Only Digital Infrastructure staff who are free of other open tickets.
          </p>
        </div>
        {hasChanges && !disabled && (
          <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            Unsaved
          </span>
        )}
      </div>
      {staffQuery.isLoading ? (
        <div className="mt-3 h-16 animate-pulse rounded-xl bg-muted" />
      ) : options.length === 0 ? (
        <p className="mt-3 font-sans text-xs text-slate-500 dark:text-slate-400">
          No DI technicians are available right now.
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-2">
            {options.map((person) => {
              const checked = selected.has(person.id);
              const isCurrentlyAssigned = serverSet.has(person.id);
              return (
                <label
                  key={person.id}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm transition-all",
                    checked
                      ? "border-gold bg-amber-50/80 dark:border-gold/40 dark:bg-gold/10"
                      : "border-slate-200/80 bg-white/80 dark:border-border dark:bg-card",
                    (disabled || assign.isPending) && "cursor-not-allowed opacity-60",
                  )}
                >
                  <span>
                    <span className="block font-medium text-slate-800 dark:text-slate-100">
                      {formatStaffCardName(person)}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {person.employeeId ? `Staff ${person.employeeId}` : person.email}
                      {isCurrentlyAssigned ? " · assigned" : " · available"}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || assign.isPending}
                    onChange={() => toggle(person.id)}
                    className="size-4 accent-[#224c94]"
                  />
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex justify-end">
            <WriteButton
              type="button"
              pending={assign.isPending}
              disabled={disabled || !hasChanges}
              onClick={handleSave}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-navy px-4 text-xs font-medium text-navy-foreground transition-all hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gold dark:text-navy"
            >
              {assign.isPending ? "Saving..." : "Save"}
            </WriteButton>
          </div>
        </>
      )}
    </div>
  );
}
