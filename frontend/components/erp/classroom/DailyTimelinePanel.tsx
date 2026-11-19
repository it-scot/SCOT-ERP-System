"use client";

import { useMemo, useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { useClassroomTimeline } from "@/hooks/use-classroom";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  DEPARTMENT_TIMELINE_LEGEND,
  departmentTileStyle,
  departmentTimelineTone,
} from "@/lib/classroom-department-colors";
import {
  formatRoomLabel,
  minutesToTime,
  timeToMinutes,
  todayInColomboISO,
  type ClassroomBooking,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

const DAY_START = 8 * 60;
const DAY_END = 18 * 60;
const SPAN = DAY_END - DAY_START;

function pct(startMin: number, endMin: number) {
  const left = ((Math.max(startMin, DAY_START) - DAY_START) / SPAN) * 100;
  const right = ((Math.min(endMin, DAY_END) - DAY_START) / SPAN) * 100;
  return {
    left: `${Math.max(0, left)}%`,
    width: `${Math.max(1.5, right - left)}%`,
  };
}

const HOUR_MARKS = Array.from({ length: 11 }, (_, i) => DAY_START + i * 60);

export function DailyTimelinePanel({
  actorUserId,
  actorRole,
  onSelect,
}: {
  actorUserId: string;
  actorRole: DashboardView;
  onSelect: (booking: ClassroomBooking) => void;
}) {
  const [date, setDate] = useState(todayInColomboISO());
  const query = useClassroomTimeline(
    actorUserId,
    actorRole,
    date,
    undefined,
    true,
  );

  const rows = query.data?.rooms ?? [];
  const hourLabels = useMemo(
    () => HOUR_MARKS.map((m) => minutesToTime(m)),
    [],
  );

  const activeLegend = useMemo(() => {
    const seen = new Set<string>();
    const tones = [];
    for (const row of rows) {
      for (const b of row.bookings) {
        const tone = departmentTimelineTone(b.department);
        const key = tone.label;
        if (seen.has(key)) continue;
        seen.add(key);
        tones.push(tone);
      }
    }
    return tones.length > 0 ? tones : DEPARTMENT_TIMELINE_LEGEND.slice(0, 6);
  }, [rows]);

  return (
    <div className="flex flex-col gap-4">
      {/* Title + date stay outside the chart scroll — never clipped by sticky/chart scroll */}
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-3 shrink-0 bg-[#f0f3ff]/95 pb-0.5 backdrop-blur-sm dark:bg-background/95">
        <div>
          <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Daily timeline
          </h2>
          <p className="text-xs text-slate-500">
            Room-by-room Gantt for 08:00–18:00 (campus-wide). Department color
            fades left → transparent.
          </p>
        </div>
        <div className="w-full max-w-[11rem]">
          <label className="mb-1 block text-xs text-slate-500">Date</label>
          <DatePicker value={date} onChange={setDate} />
        </div>
      </div>

      {query.isLoading && (
        <div className="h-56 animate-pulse rounded-2xl bg-muted" />
      )}
      {query.isError && (
        <p className="text-sm text-rose-600">Could not load timeline.</p>
      )}

      {!query.isLoading && (
        <div
          className={cn(
            "flex min-h-[280px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm",
            "h-[calc(100vh-300px)] max-h-[calc(100vh-300px)]",
            "dark:border-border dark:bg-card/90",
          )}
        >
          {/* Horizontal scroll wraps header + rows so columns stay aligned */}
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
            <div className="flex h-full min-w-[720px] flex-col">
              {/* Time scale is a flex sibling above rooms — not viewport-sticky */}
              <div
                className={cn(
                  "shrink-0 border-b border-slate-200/80 bg-white px-3 pt-3 pb-2 sm:px-4",
                  "dark:border-border dark:bg-card",
                )}
              >
                <div className="grid grid-cols-[9rem_1fr] gap-2 text-[10px] font-medium text-slate-500 sm:grid-cols-[11rem_1fr]">
                  <div className="flex items-end pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Room
                  </div>
                  <div className="relative h-5">
                    {hourLabels.map((label, i) => (
                      <span
                        key={label}
                        className="absolute -translate-x-1/2"
                        style={{
                          left: `${(i / (hourLabels.length - 1)) * 100}%`,
                        }}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Scrollable room rows only */}
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3 sm:px-4">
                {rows.map(({ room, bookings }) => (
                  <div
                    key={room.id}
                    className="grid grid-cols-[9rem_1fr] items-stretch gap-2 sm:grid-cols-[11rem_1fr]"
                  >
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/90 px-2 py-2 dark:border-border dark:bg-muted/30">
                      <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {room.name}
                      </p>
                      <p className="truncate text-[10px] text-slate-500">
                        {room.building} · {room.capacity}
                      </p>
                    </div>
                    <div className="relative h-[3.75rem] overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50/60 dark:border-border dark:bg-muted/20">
                      {HOUR_MARKS.map((m) => (
                        <div
                          key={m}
                          className="absolute inset-y-0 border-l border-slate-200/70 dark:border-border/60"
                          style={{
                            left: `${((m - DAY_START) / SPAN) * 100}%`,
                          }}
                        />
                      ))}
                      {bookings.map((b) => {
                        const start = timeToMinutes(b.startTime);
                        const end = timeToMinutes(b.endTime);
                        if (end <= DAY_START || start >= DAY_END) return null;
                        const box = pct(start, end);
                        const tone = departmentTimelineTone(b.department);
                        const deptLabel =
                          b.department.code?.trim() || b.department.name;
                        return (
                          <button
                            key={`${b.id}-${room.id}`}
                            type="button"
                            title={`${b.startTime}–${b.endTime} · ${b.department.name} · ${b.booker.fullName}`}
                            onClick={() => onSelect(b)}
                            className={cn(
                              "timeline-dept-tile absolute top-1.5 bottom-1.5 z-[1] space-y-0.5 overflow-hidden rounded-md border px-1.5 py-0.5 text-left shadow-sm transition-transform hover:z-10 hover:scale-[1.01]",
                              "text-slate-900 dark:text-slate-50",
                            )}
                            style={departmentTileStyle(tone, box)}
                          >
                            <p className="truncate text-[10px] font-semibold leading-tight">
                              {b.startTime}–{b.endTime}
                            </p>
                            <p className="truncate text-[9px] font-medium leading-tight text-slate-800 dark:text-slate-100">
                              {deptLabel}
                            </p>
                            <p className="truncate text-[9px] leading-tight text-slate-700 dark:text-slate-200">
                              {b.booker.fullName}
                            </p>
                          </button>
                        );
                      })}
                      {bookings.length === 0 && (
                        <span className="pointer-events-none absolute inset-0 grid place-items-center text-[10px] text-slate-400 dark:text-slate-500">
                          Free
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {rows.length === 0 && (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No active rooms.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Legend pinned to bottom of timeline card — does not scroll with rooms */}
          {rows.length > 0 && (
            <div
              className={cn(
                "shrink-0 border-t border-slate-200/80 bg-white/95 px-3 py-2.5 sm:px-4",
                "dark:border-border dark:bg-card/95",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">
                  Department colors
                </span>
                {activeLegend.map((tone) => (
                  <span
                    key={tone.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[10px] text-slate-700 dark:border-border dark:bg-muted/40 dark:text-slate-200"
                  >
                    <span
                      className="timeline-dept-swatch size-2.5 rounded-full"
                      style={{ ["--dept-rgb" as string]: tone.rgb }}
                      aria-hidden
                    />
                    {tone.label}
                  </span>
                ))}
              </div>
              {rows.some((r) => r.bookings.length > 0) && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Click a block to open booking details
                  {rows[0]
                    ? ` · rooms like ${formatRoomLabel(rows[0].room)}`
                    : ""}
                  .
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
