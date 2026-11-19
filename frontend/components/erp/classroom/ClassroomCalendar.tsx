"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import {
  earliestBookableDateISO,
  formatBookingDate,
  frozenWeekendDatesISO,
  todayInColomboISO,
  type ClassroomBooking,
  type ClassroomCalendarScope,
} from "@/lib/classroom";
import { getSriLankaHoliday } from "@/lib/sri-lanka-holidays";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function mondayIndex(year: number, month: number, day: number) {
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (dow + 6) % 7;
}

function toISO(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function ClassroomCalendar({
  year,
  month,
  bookings,
  actorUserId,
  scope,
  onScopeChange,
  onPrev,
  onNext,
  onDayClick,
  loading,
  showMyBookingsScope = true,
  showDepartmentFilter = true,
}: {
  year: number;
  month: number;
  bookings: ClassroomBooking[];
  actorUserId: string;
  scope: ClassroomCalendarScope;
  onScopeChange: (scope: ClassroomCalendarScope) => void;
  onPrev: () => void;
  onNext: () => void;
  onDayClick: (dateISO: string) => void;
  loading?: boolean;
  /** Employee/HOD only — admins stay on campus-wide All bookings. */
  showMyBookingsScope?: boolean;
  showDepartmentFilter?: boolean;
}) {
  const totalDays = daysInMonth(year, month);
  const startPad = mondayIndex(year, month, 1);
  const today = todayInColomboISO();
  const earliest = earliestBookableDateISO();
  const frozen = useMemo(() => new Set(frozenWeekendDatesISO()), []);

  const byDay = useMemo(() => {
    const map = new Map<number, ClassroomBooking[]>();
    for (const b of bookings) {
      if (b.status !== "CONFIRMED") continue;
      const day = Number(b.date.slice(0, 10).split("-")[2]);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(b);
    }
    return map;
  }, [bookings]);

  const title = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(
    "en-GB",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );

  const cells: Array<{ day: number | null }> = [];
  for (let i = 0; i < startPad; i++) cells.push({ day: null });
  for (let d = 1; d <= totalDays; d++) cells.push({ day: d });
  while (cells.length % 7 !== 0) cells.push({ day: null });

  const scopes: { id: ClassroomCalendarScope; label: string }[] = [
    { id: "ALL", label: "All bookings" },
    ...(showMyBookingsScope
      ? [{ id: "MINE" as const, label: "My bookings" }]
      : []),
    ...(showDepartmentFilter
      ? [{ id: "DEPARTMENT" as const, label: "Department" }]
      : []),
  ];
  const showScopeToggle = scopes.length > 1;

  return (
    <div className="space-y-3">
      {(showScopeToggle || loading) && (
        <div className="flex flex-wrap items-center gap-2">
          {showScopeToggle && (
            <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1 dark:border-border dark:bg-card/80">
              {scopes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onScopeChange(s.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    scope === s.id
                      ? "bg-[#071b3c] text-white dark:bg-[#224c94]"
                      : "text-slate-600 hover:bg-muted dark:text-slate-300",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
          {loading && (
            <span className="text-xs text-slate-500">Updating…</span>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-border">
          <button
            type="button"
            onClick={onPrev}
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <button
            type="button"
            onClick={onNext}
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-px bg-slate-100 dark:bg-border/60">
          {WEEKDAYS.map((d) => (
            <div
              key={d}
              className="bg-card px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500"
            >
              {d}
            </div>
          ))}
          {cells.map((cell, idx) => {
            if (!cell.day) {
              return (
                <div
                  key={idx}
                  className="min-h-[88px] bg-slate-50/80 p-1.5 dark:bg-muted/20 sm:min-h-[110px]"
                />
              );
            }

            const iso = toISO(year, month, cell.day);
            const items = byDay.get(cell.day) ?? [];
            const holiday = getSriLankaHoliday(iso);
            const isToday = iso === today;
            const hasMine = items.some((b) => b.bookerId === actorUserId);
            const blocked = iso < earliest || frozen.has(iso) || iso < today;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onDayClick(iso)}
                title={[
                  formatBookingDate(iso),
                  holiday ? holiday.name : null,
                  items.length
                    ? `${items.length} booking${items.length === 1 ? "" : "s"}`
                    : "No bookings",
                  blocked ? "Past / lead time / freeze (view only)" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                className={cn(
                  "relative min-h-[88px] p-1.5 text-left transition-colors sm:min-h-[110px]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  // Default open day
                  "bg-card hover:bg-slate-50 dark:hover:bg-muted/40",
                  // Blocked (past / lead time / Friday freeze) — clear muted gray
                  blocked &&
                    !holiday &&
                    !hasMine &&
                    "bg-slate-200/80 text-slate-600 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800",
                  // My booking day — visible sky tint
                  hasMine &&
                    !holiday &&
                    "bg-sky-100 hover:bg-sky-200/70 dark:bg-sky-900/50 dark:hover:bg-sky-900/65",
                  // Holiday — stronger soft amber/gold (wins over my-booking / blocked)
                  holiday &&
                    "bg-amber-100 hover:bg-amber-200/80 dark:bg-amber-900/50 dark:hover:bg-amber-900/65",
                  // Blocked holiday / my-day: keep tint, add slate edge cue
                  blocked &&
                    (holiday || hasMine) &&
                    "ring-1 ring-inset ring-slate-300/70 dark:ring-slate-600/70",
                  isToday && "ring-2 ring-inset ring-[#224c94] dark:ring-blue-400",
                )}
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold",
                      isToday
                        ? "bg-[#071b3c] text-white dark:bg-[#224c94]"
                        : blocked && !holiday && !hasMine
                          ? "text-slate-500 dark:text-slate-400"
                          : "text-slate-800 dark:text-slate-100",
                    )}
                  >
                    {cell.day}
                  </span>
                  {holiday && (
                    <span className="truncate text-[9px] font-semibold text-amber-800 dark:text-amber-200">
                      {holiday.type === "poya" ? "Poya" : "Holiday"}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  {items.slice(0, 3).map((b) => (
                    <div
                      key={b.id}
                      className={cn(
                        "block w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium",
                        b.bookerId === actorUserId
                          ? "bg-[#f4b700]/85 text-[#071b3c]"
                          : "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
                      )}
                    >
                      {b.startTime}{" "}
                      {b.rooms[0]?.room.name ??
                        b.department.code ??
                        b.department.name}
                    </div>
                  ))}
                  {items.length > 3 && (
                    <p className="px-1 text-[10px] text-slate-500">
                      +{items.length - 3} more
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-amber-100 ring-1 ring-amber-400 dark:bg-amber-900/50 dark:ring-amber-600" />
          Poya / public holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-sky-100 ring-1 ring-sky-400 dark:bg-sky-900/50 dark:ring-sky-600" />
          Day with my booking
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-[#071b3c] dark:bg-[#224c94]" />
          Today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-slate-200 ring-1 ring-slate-400 dark:bg-slate-800 dark:ring-slate-500" />
          Past / lead time / Friday freeze
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-[#f4b700]" />
          My booking chip
        </span>
      </div>
    </div>
  );
}
