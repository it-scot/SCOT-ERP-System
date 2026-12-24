"use client";

import { useCampusCalendar } from "@/hooks/use-staff-requests";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { monthEndKey, monthStartKey, colomboDateKey } from "@/lib/bookings";

export function OverviewCalendarEvents({ monthDate }: { monthDate?: string }) {
  const actor = useDashboardActor();
  const month = monthDate ?? colomboDateKey();
  const query = useCampusCalendar(actor.user?.id ?? null, monthStartKey(month), monthEndKey(month));
  const events = query.data ?? [];

  if (query.isLoading) {
    return <div className="mt-3 h-16 animate-pulse rounded-xl bg-muted" />;
  }
  if (query.isError) {
    return (
      <p className="mt-3 font-sans text-xs text-rose-600 dark:text-rose-300">
        Could not load resignation and meeting events.
      </p>
    );
  }
  if (events.length === 0) return null;

  return (
    <ul className="mt-3 space-y-2">
      {events.map((event) => (
        <li
          key={event.id}
          className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 dark:border-border dark:bg-card/80"
        >
          <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
            {event.title}
          </p>
          <p className="font-sans text-[11px] text-slate-500">
            {new Date(event.startAt).toLocaleString()} –{" "}
            {new Date(event.endAt).toLocaleTimeString()}
          </p>
        </li>
      ))}
    </ul>
  );
}
