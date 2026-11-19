"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import {
  cartesianTooltipProps,
  ChartTooltipShell,
} from "@/components/erp/charts/ChartTooltip";
import { DatePicker } from "@/components/ui/date-picker";
import { useClassroomUtilization } from "@/hooks/use-classroom";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSettings } from "@/hooks/use-settings";
import { downloadClassroomUtilizationPdf } from "@/lib/classroom-utilization-pdf";
import {
  formatBookingDate,
  formatRoomLabel,
  todayInColomboISO,
  type ClassroomUtilizationRoomRow,
} from "@/lib/classroom";
import type { DashboardView } from "@/lib/dashboard-view";
import { thisMonthRange, thisWeekRange } from "@/lib/work-logs";
import { cn } from "@/lib/utils";

const field =
  "h-9 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";

const card =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

type Preset = "today" | "week" | "month" | "custom";

function rangeForPreset(preset: Preset): { from: string; to: string } {
  const today = todayInColomboISO();
  if (preset === "today") return { from: today, to: today };
  if (preset === "week") return thisWeekRange();
  if (preset === "month") return thisMonthRange();
  return { from: today, to: today };
}

function RoomUtilTable({
  rows,
  empty,
}: {
  rows: ClassroomUtilizationRoomRow[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-500">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-2 py-2 font-medium">Room</th>
            <th className="px-2 py-2 font-medium">Util %</th>
            <th className="px-2 py-2 font-medium">Booked h</th>
            <th className="px-2 py-2 font-medium">Bookings</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.roomId}
              className="border-b border-slate-100 dark:border-border/60"
            >
              <td className="px-2 py-2 text-slate-800 dark:text-slate-100">
                {formatRoomLabel(r)}
              </td>
              <td className="px-2 py-2 font-medium text-slate-800 dark:text-slate-100">
                {r.utilizationPct}%
              </td>
              <td className="px-2 py-2 text-slate-600 dark:text-slate-300">
                {r.bookedHours}
              </td>
              <td className="px-2 py-2 text-slate-600 dark:text-slate-300">
                {r.bookingCount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ClassroomUtilizationReport({
  actorRole,
  showHeader = false,
}: {
  actorRole: DashboardView;
  showHeader?: boolean;
}) {
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const settingsQuery = useSettings();
  const initial = rangeForPreset("month");
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (preset === "custom") return;
    const next = rangeForPreset(preset);
    setFrom(next.from);
    setTo(next.to);
  }, [preset]);

  const query = useClassroomUtilization(
    actorUserId,
    actorRole,
    from,
    to,
    Boolean(actorUserId),
  );
  const report = query.data;

  const roomChart = useMemo(
    () =>
      (report?.rooms ?? [])
        .slice()
        .sort((a, b) => b.utilizationPct - a.utilizationPct)
        .slice(0, 12)
        .map((r) => ({
          name: r.name,
          full: formatRoomLabel(r),
          pct: r.utilizationPct,
        })),
    [report?.rooms],
  );

  const deptChart = useMemo(
    () =>
      (report?.departments ?? []).slice(0, 10).map((d) => ({
        name: d.code?.trim() || d.name,
        hours: d.bookedHours,
        full: d.name,
      })),
    [report?.departments],
  );

  const peakChart = useMemo(
    () =>
      (report?.peakHours ?? []).map((h) => ({
        name: h.label,
        hours: h.bookedHours,
      })),
    [report?.peakHours],
  );

  const onExport = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await downloadClassroomUtilizationPdf(report, {
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("PDF downloaded");
    } catch {
      toast.error("Could not export PDF");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {showHeader && (
        <div>
          <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Classroom utilization
          </h2>
          <p className="text-xs text-slate-500">
            Booked hours vs available 08:00–18:00 capacity across active rooms.
          </p>
        </div>
      )}

      <div className={cn(card, "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end")}>
        <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
          {(
            [
              { id: "today", label: "Today" },
              { id: "week", label: "This week" },
              { id: "month", label: "This month" },
              { id: "custom", label: "Custom" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                preset === p.id
                  ? "bg-card text-slate-900 shadow-sm dark:text-slate-100"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              From
            </label>
            <DatePicker
              value={from}
              onChange={(v) => {
                setPreset("custom");
                setFrom(v);
              }}
              className={cn(field, "w-[9.5rem]")}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              To
            </label>
            <DatePicker
              value={to}
              min={from || undefined}
              onChange={(v) => {
                setPreset("custom");
                setTo(v);
              }}
              className={cn(field, "w-[9.5rem]")}
            />
          </div>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs"
          >
            <RefreshCcw className="size-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={!report || exporting}
            onClick={() => void onExport()}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium disabled:opacity-60"
          >
            <Download className="size-3.5" />
            {exporting ? "Exporting…" : "Export PDF"}
          </button>
        </div>
      </div>

      {query.isLoading && (
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      )}
      {query.isError && (
        <p className="text-sm text-rose-600">Could not load utilization data.</p>
      )}

      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Utilization",
                value: `${report.summary.utilizationPct}%`,
                hint: `${report.summary.bookedHours}h / ${report.summary.availableHours}h`,
              },
              {
                label: "Confirmed bookings",
                value: String(report.summary.bookingCount),
                hint: `${formatBookingDate(report.from)} – ${formatBookingDate(report.to)}`,
              },
              {
                label: "Active rooms",
                value: String(report.summary.roomCount),
                hint: `${report.dayCount} day${report.dayCount === 1 ? "" : "s"} · ${report.hoursPerDay}h/day`,
              },
              {
                label: "Peak hour",
                value: report.summary.peakHourLabel ?? "—",
                hint: "Highest booked room-hours",
              },
            ].map((c) => (
              <div key={c.label} className={card}>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {c.label}
                </p>
                <p className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {c.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{c.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={card}>
              <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                Room utilization %
              </h3>
              <div className="h-64">
                {roomChart.length === 0 ? (
                  <p className="text-xs text-slate-500">No room data.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={roomChart} margin={{ left: 0, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={60} />
                      <YAxis tick={{ fontSize: 10 }} unit="%" />
                      <RechartsTooltip
                        {...cartesianTooltipProps}
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const row = payload[0].payload as {
                            full: string;
                            pct: number;
                          };
                          return (
                            <ChartTooltipShell>
                              <p className="font-medium">{row.full}</p>
                              <p className="text-xs text-slate-500">
                                {row.pct}% utilized
                              </p>
                            </ChartTooltipShell>
                          );
                        }}
                      />
                      <Bar dataKey="pct" fill="#224c94" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className={card}>
              <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                Peak hours (room-hours)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peakChart}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RechartsTooltip {...cartesianTooltipProps} />
                    <Bar dataKey="hours" fill="#f4b700" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={card}>
              <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                By department
              </h3>
              <div className="mb-4 h-56">
                {deptChart.length === 0 ? (
                  <p className="text-xs text-slate-500">No department bookings.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deptChart} layout="vertical" margin={{ left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis type="number" tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 10 }} />
                      <RechartsTooltip
                        {...cartesianTooltipProps}
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const row = payload[0].payload as {
                            full: string;
                            hours: number;
                          };
                          return (
                            <ChartTooltipShell>
                              <p className="font-medium">{row.full}</p>
                              <p className="text-xs text-slate-500">
                                {row.hours} booked hours
                              </p>
                            </ChartTooltipShell>
                          );
                        }}
                      />
                      <Bar dataKey="hours" fill="#071b3c" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              {(report.departments.length > 0) && (
                <div className="overflow-x-auto border-t pt-3 dark:border-border">
                  <table className="w-full text-left text-sm">
                    <thead className="text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1 font-medium">Department</th>
                        <th className="px-2 py-1 font-medium">Hours</th>
                        <th className="px-2 py-1 font-medium">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.departments.map((d) => (
                        <tr key={d.departmentId} className="border-t border-slate-100 dark:border-border/60">
                          <td className="px-2 py-1.5">{d.name}</td>
                          <td className="px-2 py-1.5">{d.bookedHours}</td>
                          <td className="px-2 py-1.5">{d.sharePct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className={card}>
                <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Most used
                </h3>
                <RoomUtilTable
                  rows={report.mostUsed}
                  empty="No usage in this range."
                />
              </div>
              <div className={card}>
                <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Least used
                </h3>
                <RoomUtilTable
                  rows={report.leastUsed}
                  empty="No rooms."
                />
              </div>
              <div className={card}>
                <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Under-utilized (&lt; 20%)
                </h3>
                <RoomUtilTable
                  rows={report.underUtilized}
                  empty="No under-utilized rooms."
                />
              </div>
            </div>
          </div>

          <div className={card}>
            <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
              All rooms
            </h3>
            <RoomUtilTable rows={report.rooms} empty="No active rooms." />
          </div>
        </>
      )}
    </div>
  );
}
