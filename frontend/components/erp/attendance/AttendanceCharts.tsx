"use client";

import { motion } from "framer-motion";
import { useMemo, type ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  cartesianTooltipProps,
  ChartTooltipShell,
  donutTooltipProps,
} from "@/components/erp/charts/ChartTooltip";
import { useTheme } from "@/components/erp/ThemeProvider";
import {
  MONTH_LABELS,
  parseDateOnly,
  type AttendanceRecord,
  type AttendanceStatus,
  type AttendanceSummary,
  type AttendanceYearTrend,
} from "@/lib/attendance";

const STATUS_CHART: Array<{
  key: AttendanceStatus;
  name: string;
  color: string;
  summaryKey: keyof Pick<AttendanceSummary, "present" | "late" | "absent" | "onLeave" | "holiday">;
}> = [
  { key: "PRESENT", name: "Present", color: "#224c94", summaryKey: "present" },
  { key: "LATE", name: "Late", color: "#f4b700", summaryKey: "late" },
  { key: "ABSENT", name: "Absent", color: "#e11d48", summaryKey: "absent" },
  { key: "ON_LEAVE", name: "On Leave", color: "#0ea5e9", summaryKey: "onLeave" },
  { key: "HOLIDAY", name: "Holiday", color: "#64748b", summaryKey: "holiday" },
];

export function AttendanceCharts({
  year,
  month,
  summary,
  dailyTrend,
  yearTrend,
  records,
}: {
  year: number;
  month: number;
  summary: AttendanceSummary;
  dailyTrend?: Array<{
    date: string;
    late: number;
    present: number;
    otHours: number;
  }>;
  yearTrend?: AttendanceYearTrend[];
  records?: AttendanceRecord[];
}) {
  const { dark } = useTheme();
  const axis = dark ? "#94a3b8" : "#64748b";
  const grid = dark ? "rgba(148,163,184,0.18)" : "rgba(15,23,42,0.08)";

  const statusData = useMemo(() => {
    const total =
      summary.present +
      summary.late +
      summary.absent +
      summary.onLeave +
      summary.holiday;
    return STATUS_CHART.map((row) => {
      const value = summary[row.summaryKey];
      return {
        ...row,
        value,
        percent: total === 0 ? 0 : Math.round((value / total) * 100),
      };
    }).filter((row) => row.value > 0);
  }, [summary]);

  const statusTotal =
    summary.present + summary.late + summary.absent + summary.onLeave + summary.holiday;

  const daily = useMemo(() => {
    if (dailyTrend) {
      return dailyTrend.map((row) => ({
        label: String(parseDateOnly(row.date).getDate()),
        present: row.present,
        late: row.late,
        otHours: row.otHours,
      }));
    }
    if (!records?.length) return [];
    const byDay = new Map<
      number,
      { label: string; present: number; late: number; otHours: number }
    >();
    for (const row of records) {
      const day = parseDateOnly(row.date).getDate();
      const current = byDay.get(day) ?? {
        label: String(day),
        present: 0,
        late: 0,
        otHours: 0,
      };
      if (row.status === "PRESENT" || row.status === "LATE") current.present += 1;
      if (row.status === "LATE") current.late += 1;
      current.otHours += row.otHours;
      byDay.set(day, current);
    }
    return [...byDay.values()].sort((a, b) => Number(a.label) - Number(b.label));
  }, [dailyTrend, records]);

  const yearly = useMemo(() => {
    if (!yearTrend) return [];
    return yearTrend.map((row) => ({
      label: MONTH_LABELS[row.month - 1].slice(0, 3),
      present: row.present,
      late: row.late,
      otHours: row.otHours,
    }));
  }, [yearTrend]);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard
        title="Attendance status"
        subtitle={`${MONTH_LABELS[month - 1]} ${year} distribution`}
        bodyClassName="h-auto sm:h-[260px]"
      >
        {statusTotal === 0 ? (
          <div className="h-[240px] sm:h-full">
            <EmptyChart text="No attendance statuses to chart yet." />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-1 sm:h-full sm:flex-row sm:items-center sm:gap-5 sm:py-0">
            <div className="relative mx-auto h-[188px] w-[188px] shrink-0 sm:mx-0 sm:h-[204px] sm:w-[204px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={3}
                    stroke="none"
                    isAnimationActive
                    animationDuration={700}
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    {...donutTooltipProps}
                    content={({ active, payload }) => {
                      if (!active || !payload?.[0]) return null;
                      const row = payload[0].payload as (typeof statusData)[number];
                      return (
                        <ChartTooltipShell>
                          <p className="font-medium">{row.name}</p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {row.value} · {row.percent}%
                          </p>
                        </ChartTooltipShell>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="font-sans text-2xl font-bold leading-none tracking-tight text-slate-900 dark:text-slate-100">
                  {statusTotal}
                </p>
                <p className="mt-1 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  records
                </p>
              </div>
            </div>
            <ul className="w-full min-w-0 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-1 sm:divide-y-0 sm:space-y-2.5 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 dark:divide-border/60 dark:border-border/60 dark:bg-muted/20 sm:dark:bg-transparent">
              {STATUS_CHART.map((row) => {
                const value = summary[row.summaryKey];
                const percent =
                  statusTotal === 0 ? 0 : Math.round((value / statusTotal) * 100);
                return (
                  <li
                    key={row.key}
                    className="flex items-center gap-2.5 py-2 font-sans text-xs text-slate-600 sm:py-0 dark:text-slate-300"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: row.color }}
                    />
                    <span className="min-w-0 flex-1 truncate">{row.name}</span>
                    <span className="shrink-0 tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {value}
                    </span>
                    <span className="w-10 shrink-0 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {percent}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Attendance trend" subtitle={`${MONTH_LABELS[month - 1]} ${year}`}>
        {daily.length === 0 ? (
          <EmptyChart text="No daily attendance trend for this month." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={daily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: axis, fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis tick={{ fill: axis, fontSize: 10 }} allowDecimals={false} />
              <RechartsTooltip
                {...cartesianTooltipProps}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <ChartTooltipShell>
                      <p className="font-medium">Day {label}</p>
                      {payload.map((entry) => (
                        <p
                          key={String(entry.dataKey)}
                          className="mt-0.5 text-slate-500 dark:text-slate-400"
                        >
                          {entry.name}: {entry.value}
                        </p>
                      ))}
                    </ChartTooltipShell>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="present" name="Present" fill="#224c94" radius={[4, 4, 0, 0]} />
              <Bar dataKey="late" name="Late" fill="#f4b700" radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="otHours"
                name="OT hours"
                stroke={dark ? "#93c5fd" : "#071b3c"}
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      {yearly.length > 0 ? (
        <ChartCard title="Late days & OT hours" subtitle={`Year ${year}`} className="xl:col-span-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={yearly} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={grid} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: axis, fontSize: 10 }} />
              <YAxis yAxisId="left" tick={{ fill: axis, fontSize: 10 }} allowDecimals={false} />
              <YAxis yAxisId="right" orientation="right" tick={{ fill: axis, fontSize: 10 }} />
              <RechartsTooltip
                {...cartesianTooltipProps}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <ChartTooltipShell>
                      <p className="font-medium">{label}</p>
                      {payload.map((entry) => (
                        <p
                          key={String(entry.dataKey)}
                          className="mt-0.5 text-slate-500 dark:text-slate-400"
                        >
                          {entry.name}: {entry.value}
                        </p>
                      ))}
                    </ChartTooltipShell>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="late" name="Late days" fill="#f4b700" radius={[4, 4, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="otHours"
                name="OT hours"
                stroke={dark ? "#93c5fd" : "#071b3c"}
                strokeWidth={2}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      ) : null}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className,
  bodyClassName = "h-[240px] sm:h-[260px]",
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className={`min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md sm:p-5 dark:border-border dark:bg-card/90 ${className ?? ""}`}
    >
      <div className="mb-3">
        <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <div className={bodyClassName}>{children}</div>
    </motion.section>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-border">
      <p className="font-sans text-sm text-slate-500">{text}</p>
    </div>
  );
}
