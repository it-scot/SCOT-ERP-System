"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/components/erp/ThemeProvider";
import { MONTH_LABELS, parseDateOnly, type AttendanceMonthResponse } from "@/lib/attendance";

export function AttendanceCharts({ data }: { data: AttendanceMonthResponse }) {
  const { dark } = useTheme();
  const axis = dark ? "#94a3b8" : "#64748b";
  const grid = dark ? "rgba(148,163,184,0.18)" : "rgba(15,23,42,0.08)";
  const tooltipStyle = {
    background: dark ? "#1e293b" : "#ffffff",
    border: dark ? "1px solid rgba(255,255,255,0.12)" : "1px solid #e2e8f0",
    borderRadius: 12,
    fontSize: 12,
  };

  const daily = data.dailyTrend.map((row) => ({
    label: String(parseDateOnly(row.date).getDate()),
    present: row.present,
    late: row.late,
    otHours: row.otHours,
  }));

  const yearly = data.yearTrend.map((row) => ({
    label: MONTH_LABELS[row.month - 1].slice(0, 3),
    present: row.present,
    late: row.late,
    otHours: row.otHours,
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard title="Attendance trend" subtitle={`${MONTH_LABELS[data.month - 1]} ${data.year}`}>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={daily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fill: axis, fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fill: axis, fontSize: 10 }} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} />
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
      </ChartCard>
      <ChartCard title="Late days & OT hours" subtitle={`Year ${data.year}`}>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={yearly} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fill: axis, fontSize: 10 }} />
            <YAxis yAxisId="left" tick={{ fill: axis, fontSize: 10 }} allowDecimals={false} />
            <YAxis yAxisId="right" orientation="right" tick={{ fill: axis, fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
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
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md sm:p-5 dark:border-border dark:bg-card/90"
    >
      <div className="mb-3">
        <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <div className="h-[260px]">{children}</div>
    </motion.section>
  );
}
