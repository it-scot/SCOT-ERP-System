"use client";

import { Lock, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { YearRecapPlayer } from "@/components/erp/overview/YearRecapPlayer";
import { useActivityYear } from "@/hooks/use-activity";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  getRecapSchedule,
  type ActivityDay,
  type ActivityKind,
} from "@/lib/activity";
import { addDateKey, colomboDateKey } from "@/lib/bookings";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function intensityLevel(score: number) {
  if (score <= 0) return 0;
  if (score <= 2) return 1;
  if (score <= 5) return 2;
  if (score <= 10) return 3;
  return 4;
}

function cellClass(day: ActivityDay | undefined, inYear: boolean) {
  if (!inYear) return "bg-transparent";
  const level = intensityLevel(day?.score ?? 0);
  const kind = day?.dominantType ?? "visit";
  if (level === 0) {
    return "bg-slate-200/80 dark:bg-slate-800";
  }
  const palette: Record<ActivityKind, string[]> = {
    visit: [
      "",
      "bg-navy/25 dark:bg-sky-900/70",
      "bg-navy/45 dark:bg-sky-800",
      "bg-navy/70 dark:bg-sky-600",
      "bg-navy dark:bg-sky-400",
    ],
    leave: [
      "",
      "bg-amber-200 dark:bg-amber-900/70",
      "bg-amber-300 dark:bg-amber-700",
      "bg-amber-500 dark:bg-amber-500",
      "bg-amber-700 dark:bg-amber-300",
    ],
    ticket: [
      "",
      "bg-rose-200 dark:bg-rose-900/70",
      "bg-rose-300 dark:bg-rose-700",
      "bg-rose-500 dark:bg-rose-500",
      "bg-rose-700 dark:bg-rose-300",
    ],
    booking: [
      "",
      "bg-yellow-200 dark:bg-yellow-900/60",
      "bg-gold/60 dark:bg-yellow-700",
      "bg-gold dark:bg-gold",
      "bg-amber-600 dark:bg-yellow-300",
    ],
    task: [
      "",
      "bg-emerald-200 dark:bg-emerald-900/70",
      "bg-emerald-300 dark:bg-emerald-700",
      "bg-emerald-500 dark:bg-emerald-500",
      "bg-emerald-700 dark:bg-emerald-300",
    ],
    other: [
      "",
      "bg-slate-300 dark:bg-slate-700",
      "bg-slate-400 dark:bg-slate-500",
      "bg-slate-600 dark:bg-slate-400",
      "bg-slate-800 dark:bg-slate-200",
    ],
    mixed: [
      "",
      "bg-steel/30 dark:bg-indigo-900/70",
      "bg-steel/50 dark:bg-indigo-700",
      "bg-steel dark:bg-indigo-500",
      "bg-navy dark:bg-gold",
    ],
  };
  return palette[kind][level];
}

function yearWeeks(year: number) {
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const startDate = new Date(`${start}T12:00:00+05:30`);
  const mondayOffset = (startDate.getDay() + 6) % 7;
  const gridStart = addDateKey(start, -mondayOffset);
  const weeks: string[][] = [];
  let cursor = gridStart;
  while (weeks.length < 54) {
    const week: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      week.push(cursor);
      cursor = addDateKey(cursor, 1);
    }
    weeks.push(week);
    if (week[6]! >= end) break;
  }
  return weeks;
}

export function ActivityContributionGraph() {
  const actor = useDashboardActor();
  const today = colomboDateKey();
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [hover, setHover] = useState<ActivityDay | { date: string } | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);
  const query = useActivityYear(actor.user?.id ?? null, year);
  const byDate = useMemo(() => {
    const map = new Map<string, ActivityDay>();
    for (const day of query.data?.days ?? []) map.set(day.date, day);
    return map;
  }, [query.data?.days]);
  const weeks = useMemo(() => yearWeeks(year), [year]);
  const recapSchedule = useMemo(() => getRecapSchedule(today), [today]);

  return (
    <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-slate-700/80 dark:bg-slate-900/80 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-sans text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Campus activity · {year}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Activity year"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          >
            {[currentYear, currentYear - 1, currentYear - 2].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!recapSchedule.unlocked}
            title={recapSchedule.unlocksText}
            aria-label={
              recapSchedule.unlocked
                ? `Open ${recapSchedule.label}`
                : `${recapSchedule.label} — ${recapSchedule.unlocksText}`
            }
            onClick={() => {
              if (recapSchedule.unlocked) setRecapOpen(true);
            }}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 font-sans text-xs font-semibold transition-all",
              recapSchedule.unlocked
                ? "cursor-pointer border border-[#f4b700]/45 bg-gradient-to-r from-[#071b3c] via-[#13326b] to-[#1e468a] text-white shadow-sm hover:scale-[1.02] hover:shadow-md active:scale-[0.98] dark:border-[#f4b700]/60 dark:from-[#f4b700] dark:via-[#f7c83b] dark:to-[#f4b700] dark:text-[#071b3c]"
                : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-75 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-500",
            )}
          >
            {recapSchedule.unlocked ? (
              <>
                <Sparkles className="size-3.5 shrink-0 text-[#f4b700] dark:text-[#071b3c]" />
                <span>{recapSchedule.label}</span>
                <span
                  aria-hidden
                  className="ml-0.5 size-1.5 rounded-full bg-[#f4b700] dark:bg-[#071b3c]"
                />
              </>
            ) : (
              <>
                <Lock className="size-3.5 shrink-0" />
                <span>{recapSchedule.label}</span>
                <span className="hidden rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 sm:inline dark:bg-slate-700/70 dark:text-slate-400">
                  Dec
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {query.isLoading ? (
        <div className="h-36 animate-pulse rounded-xl bg-muted" />
      ) : query.isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load activity.{" "}
          <button type="button" className="font-medium underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto pb-1">
            <div className="flex w-full min-w-[36rem] gap-1">
              <div className="mr-1 grid w-6 shrink-0 grid-rows-7 gap-[3px] pt-5">
                {WEEKDAYS.map((label, index) => (
                  <span
                    key={`${label}-${index}`}
                    className="flex items-center font-sans text-[9px] leading-none text-slate-400"
                  >
                    {label}
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="mb-1 grid gap-[3px]"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
                >
                  {weeks.map((week, index) => {
                    const firstInYear = week.find((date) => date.startsWith(String(year)));
                    const month = firstInYear ? Number(firstInYear.slice(5, 7)) - 1 : -1;
                    const showMonth =
                      Boolean(firstInYear) &&
                      (index === 0 || (firstInYear ?? "").slice(8, 10) <= "07");
                    return (
                      <span
                        key={`m-${week[0]}`}
                        className="truncate font-sans text-[9px] text-slate-400"
                      >
                        {showMonth && month >= 0 ? MONTHS[month] : ""}
                      </span>
                    );
                  })}
                </div>
                <div
                  className="grid gap-[3px]"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
                >
                  {weeks.map((week) => (
                    <div key={week[0]} className="flex flex-col gap-[3px]">
                      {week.map((date) => {
                        const inYear = date.startsWith(String(year));
                        const day = byDate.get(date);
                        return (
                          <button
                            key={date}
                            type="button"
                            disabled={!inYear}
                            title={
                              inYear
                                ? `${date}: ${day?.visits ?? 0} visits, ${day?.actions ?? 0} actions`
                                : undefined
                            }
                            onMouseEnter={() =>
                              inYear ? setHover(day ?? { date }) : undefined
                            }
                            onFocus={() =>
                              inYear ? setHover(day ?? { date }) : undefined
                            }
                            className={cn(
                              "aspect-square w-full rounded-[2px]",
                              cellClass(day, inYear),
                              inYear && "hover:ring-1 hover:ring-gold",
                            )}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-h-4 font-sans text-xs text-slate-500 dark:text-slate-400">
              {hover
                ? `${hover.date}${"score" in hover ? ` · ${hover.visits} visits · ${hover.actions} actions` : ""}`
                : `${query.data?.totals.activeDays ?? 0} day${(query.data?.totals.activeDays ?? 0) === 1 ? "" : "s"} · ${query.data?.totals.visits ?? 0} visit${(query.data?.totals.visits ?? 0) === 1 ? "" : "s"} · ${query.data?.totals.actions ?? 0} action${(query.data?.totals.actions ?? 0) === 1 ? "" : "s"}`}
            </p>
            <div className="flex items-center gap-1.5 font-sans text-[10px] text-slate-500">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className={cn(
                    "size-[11px] rounded-[2px]",
                    cellClass(
                      level === 0
                        ? undefined
                        : ({
                            score: level === 1 ? 1 : level === 2 ? 4 : level === 3 ? 8 : 12,
                            dominantType: "visit",
                          } as ActivityDay),
                      true,
                    ),
                  )}
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </>
      )}

      <YearRecapPlayer
        open={recapOpen && recapSchedule.unlocked}
        year={recapSchedule.year}
        onClose={() => setRecapOpen(false)}
      />
    </section>
  );
}
