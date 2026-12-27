"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  isWorkingDayKey,
  type WorkDayFlag,
} from "@/lib/annual-leave-submission";
import { getSriLankaHolidays, holidaysInMonth } from "@/lib/sri-lanka-holidays";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Props = {
  targetYear: number;
  selectedDates: string[];
  holidays?: string[];
  holidayNames?: Record<string, string>;
  holidayKinds?: Record<string, "poya" | "public" | "company">;
  blockedMonths?: number[];
  blockedDates?: string[];
  staffType?: "ACADEMIC" | "NON_ACADEMIC";
  schedules?: WorkDayFlag[];
};

export function AnnualLeaveReadOnlyCalendar({
  targetYear,
  selectedDates,
  holidays = [],
  holidayNames = {},
  holidayKinds = {},
  blockedMonths = [],
  blockedDates = [],
  staffType = "NON_ACADEMIC",
  schedules = [],
}: Props) {
  const blockedMonthSet = useMemo(() => new Set(blockedMonths), [blockedMonths]);
  const blockedDateSet = useMemo(() => new Set(blockedDates), [blockedDates]);
  const [month, setMonth] = useState(0);

  // Jump to the first month that has selected dates when opened / submission changes
  useEffect(() => {
    const sorted = [...selectedDates].sort();
    if (sorted.length > 0) {
      const m = Number(sorted[0].split("-")[1]) - 1;
      setMonth(Number.isFinite(m) ? Math.max(0, Math.min(11, m)) : 0);
    } else {
      setMonth(0);
    }
  }, [selectedDates]);

  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates]);

  const holidaySet = useMemo(() => {
    const set = new Set(holidays);
    for (let m = 1; m <= 12; m += 1) {
      for (const h of holidaysInMonth(targetYear, m)) {
        set.add(h.date);
      }
    }
    return set;
  }, [holidays, targetYear]);

  const checkWorking = useMemo(
    () => (iso: string) => isWorkingDayKey(iso, staffType, schedules, holidaySet),
    [holidaySet, schedules, staffType],
  );

  const monthCounts = useMemo(() => {
    const counts = Array<number>(12).fill(0);
    for (const iso of selectedDates) {
      const m = Number(iso.split("-")[1]) - 1;
      if (m >= 0 && m < 12) counts[m] += 1;
    }
    return counts;
  }, [selectedDates]);

  const monthHolidayList = useMemo(() => {
    const prefix = `${targetYear}-${String(month + 1).padStart(2, "0")}-`;
    const list: Array<{ iso: string; name: string; kind: "poya" | "public" | "company" }> = [];
    for (const iso of [...holidaySet].sort()) {
      if (!iso.startsWith(prefix)) continue;
      const sl = getSriLankaHolidays(iso);
      const name =
        holidayNames[iso] ??
        (sl.length > 0 ? sl.map((h) => h.name).join(" · ") : "Holiday");
      const kind =
        holidayKinds[iso] ??
        (sl[0]?.type === "poya" ? "poya" : sl[0]?.type === "public" ? "public" : "company");
      list.push({ iso, name, kind });
    }
    return list;
  }, [holidayKinds, holidayNames, holidaySet, month, targetYear]);

  const calendarCells = useMemo(() => {
    const first = new Date(Date.UTC(targetYear, month, 1));
    const daysInMonth = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
    const startOffset = (first.getUTCDay() + 6) % 7;
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${targetYear}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [targetYear, month]);

  return (
    <div className="space-y-3">
      {/* Month selector pills */}
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
        {MONTH_SHORT.map((label, idx) => {
          const active = month === idx;
          const count = monthCounts[idx];
          return (
            <button
              key={label}
              type="button"
              onClick={() => setMonth(idx)}
              className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? "border-[#071b3c] bg-[#071b3c] text-white dark:border-[#f4b700] dark:bg-[#f4b700] dark:text-[#071b3c]"
                  : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-muted/60"
              }`}
            >
              <span>{label}</span>
              {count > 0 && (
                <span
                  className={`ml-1 rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    active
                      ? "bg-[#f4b700] text-[#071b3c] dark:bg-[#071b3c] dark:text-white"
                      : "bg-blue-100 text-[#224c94] dark:bg-blue-900/50 dark:text-blue-200"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Month grid */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 dark:border-border dark:bg-card/80">
        <div className="mb-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth((m) => Math.max(0, m - 1))}
            disabled={month === 0}
            className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-border dark:text-slate-300 dark:hover:bg-muted cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <p className="text-sm font-bold text-slate-900 dark:text-foreground">
            {MONTH_NAMES[month]} {targetYear}
          </p>
          <button
            type="button"
            onClick={() => setMonth((m) => Math.min(11, m + 1))}
            disabled={month === 11}
            className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-border dark:text-slate-300 dark:hover:bg-muted cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 dark:text-muted-foreground">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-0.5">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-9" />;
            }
            const isHoliday = holidaySet.has(cell.iso);
            const isHrBlocked =
              blockedMonthSet.has(month + 1) || blockedDateSet.has(cell.iso);
            const slList = getSriLankaHolidays(cell.iso);
            const kind = isHoliday
              ? holidayKinds[cell.iso] ??
                (slList[0]?.type === "poya"
                  ? "poya"
                  : slList[0]?.type === "public"
                    ? "public"
                    : "company")
              : null;
            const working = checkWorking(cell.iso);
            const isSelected = selectedSet.has(cell.iso);
            const tooltip = isSelected
              ? "Selected annual leave"
              : isHrBlocked
                ? "HR Non-Leave Period"
                : !working
                  ? holidayNames[cell.iso] ??
                    (slList.length > 0
                      ? slList.map((h) => h.name).join(" · ")
                      : isHoliday
                        ? "Public / Company Holiday"
                        : "Employee Off Day")
                  : "Working day";

            const cellCls = isSelected
              ? "bg-[#071b3c] text-white shadow-sm ring-2 ring-[#f4b700] dark:bg-[#f4b700] dark:text-[#071b3c] dark:ring-[#f4b700]/60"
              : isHrBlocked
                ? "border border-rose-200/90 border-l-[3px] border-l-rose-500 bg-rose-100/80 text-rose-800 dark:border-rose-800/70 dark:border-l-rose-400 dark:bg-rose-950/50 dark:text-rose-200"
                : kind === "company"
                  ? "border border-violet-200/90 border-l-[3px] border-l-violet-500 bg-violet-100 text-violet-900 dark:border-violet-800/70 dark:border-l-violet-400 dark:bg-violet-950/55 dark:text-violet-200"
                  : isHoliday
                    ? "border border-amber-200/90 border-l-[3px] border-l-amber-500 bg-amber-100 text-amber-900 dark:border-amber-800/70 dark:border-l-amber-400 dark:bg-amber-950/55 dark:text-amber-200"
                    : !working
                      ? "border border-slate-200/90 border-l-[3px] border-l-slate-400 bg-slate-200/70 text-slate-500 dark:border-slate-700/70 dark:border-l-slate-500 dark:bg-slate-800/60 dark:text-slate-400"
                      : "border border-slate-200/60 bg-white text-slate-700 dark:border-border dark:bg-card dark:text-slate-200";

            return (
              <div
                key={cell.iso}
                title={tooltip}
                className={`flex h-9 flex-col items-center justify-center rounded-lg text-xs font-medium ${cellCls}`}
              >
                <span>{cell.day}</span>
                {isHoliday && !isSelected && (
                  <span
                    className={`mt-0.5 size-1 rounded-full ${
                      kind === "company"
                        ? "bg-violet-500 dark:bg-violet-400"
                        : "bg-amber-500 dark:bg-amber-400"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Holidays in active month */}
        {monthHolidayList.length > 0 && (
          <div className="mt-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 px-2.5 py-2 dark:border-border dark:bg-muted/30">
            <p className="mb-1 text-[11px] font-semibold text-slate-600 dark:text-muted-foreground">
              Holidays in {MONTH_NAMES[month]} {targetYear}
            </p>
            <div className="flex flex-wrap gap-1">
              {monthHolidayList.map((h) => (
                <span
                  key={h.iso}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    h.kind === "company"
                      ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300"
                      : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                  }`}
                >
                  <span className="font-semibold">
                    {Number(h.iso.slice(8, 10))} {MONTH_SHORT[month]}
                  </span>
                  <span>· {h.name}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-border dark:text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded bg-[#071b3c] ring-1 ring-[#f4b700] dark:bg-[#f4b700]" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded border border-amber-300 border-l-[3px] border-l-amber-500 bg-amber-100 dark:border-amber-700 dark:border-l-amber-400 dark:bg-amber-950/60" />
            Public / Poya
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded border border-violet-300 border-l-[3px] border-l-violet-500 bg-violet-100 dark:border-violet-700 dark:border-l-violet-400 dark:bg-violet-950/60" />
            Company
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded border border-slate-300 border-l-[3px] border-l-slate-400 bg-slate-200/80 dark:border-slate-700 dark:border-l-slate-500 dark:bg-slate-800/70" />
            Off day
          </span>
          {(blockedMonths.length > 0 || blockedDates.length > 0) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded border border-rose-300 border-l-[3px] border-l-rose-500 bg-rose-100 dark:border-rose-700 dark:border-l-rose-400 dark:bg-rose-950/60" />
              HR non-leave period
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
