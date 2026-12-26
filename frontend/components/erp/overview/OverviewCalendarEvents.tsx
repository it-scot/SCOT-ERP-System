"use client";

import Link from "next/link";
import { useState } from "react";
import { useCampusCalendar } from "@/hooks/use-staff-requests";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { monthEndKey, monthStartKey, colomboDateKey } from "@/lib/bookings";
import type { CampusCalendarEvent } from "@/lib/staff-requests";

const EVENT_LABELS: Record<CampusCalendarEvent["kind"], { label: string; badge: string }> = {
  HR_MEETING: {
    label: "HR Meeting",
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
  },
  RESIGNATION: {
    label: "Resignation",
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  },
  ASSET_HANDOVER: {
    label: "Asset Handover",
    badge: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900",
  },
  LAST_WORKING_DAY: {
    label: "Last Working Day",
    badge: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900",
  },
};

export function OverviewCalendarEvents({
  monthDate,
  now,
}: {
  monthDate?: string;
  now?: number;
}) {
  const actor = useDashboardActor();
  const month = monthDate ?? colomboDateKey();
  const query = useCampusCalendar(actor.user?.id ?? null, monthStartKey(month), monthEndKey(month));
  const [fallbackNow] = useState(() => Date.now());
  const cutoff = now ?? fallbackNow;
  const events = (query.data ?? []).filter(
    (event) => new Date(event.endAt).getTime() >= cutoff,
  );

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
      {events.map((event) => {
        const meta = EVENT_LABELS[event.kind];
        return (
          <li key={event.id}>
            <Link
              href="/requests"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 transition hover:border-slate-300 hover:shadow-sm dark:border-border dark:bg-card/80 dark:hover:border-slate-600"
            >
              <div className="min-w-0">
                <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                  {event.title}
                </p>
                <p className="font-sans text-[11px] text-slate-500">
                  {new Date(event.startAt).toLocaleString("en-LK", {
                    timeZone: "Asia/Colombo",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  –{" "}
                  {new Date(event.endAt).toLocaleTimeString("en-LK", {
                    timeZone: "Asia/Colombo",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badge}`}
              >
                {meta.label}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
