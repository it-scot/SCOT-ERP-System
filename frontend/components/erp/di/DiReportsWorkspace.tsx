"use client";

import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  FolderOpen,
  NotebookPen,
  RefreshCcw,
  Ticket,
  Timer,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/erp/AppShell";
import {
  cartesianTooltipProps,
  ChartTooltipShell,
  donutTooltipProps,
} from "@/components/erp/charts/ChartTooltip";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartmentReport } from "@/hooks/use-di-reports";
import { useSettings } from "@/hooks/use-settings";
import { formatAssetDateTime, formatRelativeTime } from "@/lib/assets";
import { downloadDepartmentReportPdf } from "@/lib/di-report-pdf";
import {
  REPORT_SCOPE_LABELS,
  REPORT_SCOPES,
  type ReportActivityItem,
  type ReportScope,
} from "@/lib/di-reports";
import {
  formatMinutesSpent,
  last30DaysRange,
  thisMonthRange,
  thisWeekRange,
  WORK_LOG_TYPE_LABELS,
} from "@/lib/work-logs";
import { DatePicker } from "@/components/ui/date-picker";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

const card =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

const STATUS_COLORS = {
  opened: "#224c94",
  resolved: "#10b981",
  closed: "#071b3c",
  reopened: "#f59e0b",
} as const;

const ACTIVITY_META: Record<
  ReportActivityItem["kind"],
  { icon: LucideIcon; tone: string; label: string }
> = {
  TICKET_OPENED: {
    icon: FolderOpen,
    tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    label: "Opened",
  },
  TICKET_CLOSED: {
    icon: CheckCircle2,
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    label: "Closed",
  },
  WORK_LOG: {
    icon: NotebookPen,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Work log",
  },
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function DiReportsWorkspace({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const settingsQuery = useSettings();
  const initialRange = last30DaysRange();
  const [preset, setPreset] = useState<"week" | "month" | "days30" | "custom">(
    "days30",
  );
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [type, setType] = useState<ReportScope>("BOTH");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!ready || embedded) return;
    if (view !== "DI") router.replace("/");
  }, [embedded, ready, router, view]);

  const applyPreset = (next: "week" | "month" | "days30" | "custom") => {
    setPreset(next);
    if (next === "week") {
      const range = thisWeekRange();
      setFrom(range.from);
      setTo(range.to);
    }
    if (next === "month") {
      const range = thisMonthRange();
      setFrom(range.from);
      setTo(range.to);
    }
    if (next === "days30") {
      const range = last30DaysRange();
      setFrom(range.from);
      setTo(range.to);
    }
  };

  const reportQuery = useDepartmentReport({
    actorUserId,
    actorRole: view === "DI" ? "DI" : null,
    from,
    to,
    type,
  });
  const report = reportQuery.data;

  const statusDonut = useMemo(() => {
    const summary = report?.ticketSummary;
    if (!summary) return [];
    const rows = [
      { key: "opened", name: "Opened", value: summary.opened, color: STATUS_COLORS.opened },
      { key: "resolved", name: "Resolved", value: summary.resolved, color: STATUS_COLORS.resolved },
      { key: "closed", name: "Closed", value: summary.closed, color: STATUS_COLORS.closed },
      { key: "reopened", name: "Reopened", value: summary.reopened, color: STATUS_COLORS.reopened },
    ];
    const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;
    return rows
      .map((row) => ({
        ...row,
        percent: Math.round((row.value / total) * 100),
      }))
      .filter((row) => row.value > 0);
  }, [report?.ticketSummary]);

  const overTimeData = report?.ticketsOverTime ?? [];

  const staffSolvedChart = useMemo(() => {
    return [...(report?.staff ?? [])]
      .filter((row) => row.ticketsSolved > 0)
      .sort(
        (a, b) =>
          b.ticketsSolved - a.ticketsSolved ||
          formatStaffCardName(a).localeCompare(formatStaffCardName(b)),
      )
      .slice(0, 10)
      .map((row) => {
        const displayName = formatStaffCardName(row);
        return {
          name: displayName.split(" ")[0] ?? displayName,
          fullName: displayName,
          solved: row.ticketsSolved,
        };
      });
  }, [report?.staff]);

  const exportPdf = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await downloadDepartmentReportPdf(report, {
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("Report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export PDF");
    } finally {
      setExporting(false);
    }
  };

  if (!ready || view !== "DI") return null;

  const showTicketCharts = type !== "WORK_LOGS";
  const ticketTotal =
    (report?.ticketSummary?.opened ?? 0) +
    (report?.ticketSummary?.resolved ?? 0) +
    (report?.ticketSummary?.closed ?? 0) +
    (report?.ticketSummary?.reopened ?? 0);

  return (
    <TooltipProvider delayDuration={200}>
      <div className={embedded ? "" : "mx-auto max-w-7xl"}>
        {!embedded && (
          <PageHeader eyebrow="Digital Infrastructure" title="Department reports">
            <button
              type="button"
              disabled={!report || exporting}
              onClick={() => void exportPdf()}
              className="btn-primary flex h-9 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              <Download className="size-4" />
              {exporting ? "Preparing PDF…" : "Download PDF"}
            </button>
          </PageHeader>
        )}
        <p className="mb-5 flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
          <BarChart3 className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
          Live counts come from the same Helpdesk tickets and DI work logs as the rest of the system.
          Date filters apply to period charts, tables, and the PDF.
        </p>

        <div className="mb-5 flex flex-wrap gap-2">
          {embedded && (
            <button
              type="button"
              disabled={!report || exporting}
              onClick={() => void exportPdf()}
              className="btn-primary flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              <Download className="size-3.5" />
              {exporting ? "Preparing PDF…" : "Download PDF"}
            </button>
          )}
          <select
            value={preset}
            onChange={(event) =>
              applyPreset(event.target.value as "week" | "month" | "days30" | "custom")
            }
            className={field}
            aria-label="Date range"
          >
            <option value="days30">Last 30 days</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="custom">Custom</option>
          </select>
          {preset === "custom" && (
            <>
              <DatePicker
                value={from}
                onChange={setFrom}
                className={`${field} w-[10.5rem]`}
                aria-label="From date"
              />
              <DatePicker
                value={to}
                onChange={setTo}
                className={`${field} w-[10.5rem]`}
                aria-label="To date"
              />
            </>
          )}
          <select
            value={type}
            onChange={(event) => setType(event.target.value as ReportScope)}
            className={field}
            aria-label="Report type"
          >
            {REPORT_SCOPES.map((option) => (
              <option key={option} value={option}>
                {REPORT_SCOPE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>

        {!actorUserId ? (
          <p className={`${card} text-sm text-slate-500`}>Sign-in identity is still loading.</p>
        ) : reportQuery.isLoading ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-72 animate-pulse rounded-2xl bg-muted" />
              <div className="h-72 animate-pulse rounded-2xl bg-muted" />
            </div>
          </div>
        ) : reportQuery.isError ? (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
            Could not load the department report.
          </p>
        ) : !report ? (
          <p className={`${card} text-sm text-slate-500`}>No report data for this range.</p>
        ) : (
          <div className="space-y-6">
            {report.liveStatus && (
              <section>
                <h2 className="mb-1 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Current helpdesk
                </h2>
                <p className="mb-3 font-sans text-xs text-slate-500">
                  Live status counts from all tickets (same source as the DI ticket queue)
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(
                    [
                      {
                        label: "Open",
                        value: report.liveStatus.open,
                        icon: FolderOpen,
                        tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
                      },
                      {
                        label: "In progress",
                        value: report.liveStatus.inProgress,
                        icon: Timer,
                        tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
                      },
                      {
                        label: "Resolved",
                        value: report.liveStatus.resolved,
                        icon: CheckCircle2,
                        tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                      },
                      {
                        label: "Reopened",
                        value: report.liveStatus.reopened,
                        icon: RefreshCcw,
                        tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
                      },
                      {
                        label: "Closed",
                        value: report.liveStatus.closed,
                        icon: Ticket,
                        tone: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
                      },
                    ] as const
                  ).map((item, index) => (
                    <motion.div
                      key={item.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.04, duration: 0.3 }}
                      whileHover={{ y: -2 }}
                      className={`${card} transition-shadow duration-300 hover:shadow-md`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-sans text-xs text-slate-500">{item.label}</p>
                          <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                            {item.value}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "grid size-9 place-items-center rounded-xl",
                            item.tone,
                          )}
                        >
                          <item.icon className="size-4" />
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            {report.ticketSummary && (
              <section>
                <h2 className="mb-1 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Period ticket activity
                </h2>
                <p className="mb-3 font-sans text-xs text-slate-500">
                  Events in {from} → {to} (opened / resolved awaiting feedback / closed / reopened)
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(
                    [
                      {
                        label: "Opened",
                        value: report.ticketSummary.opened,
                        icon: FolderOpen,
                        tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
                      },
                      {
                        label: "Resolved",
                        value: report.ticketSummary.resolved,
                        icon: CheckCircle2,
                        tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                      },
                      {
                        label: "Reopened",
                        value: report.ticketSummary.reopened,
                        icon: RefreshCcw,
                        tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
                      },
                      {
                        label: "Closed",
                        value: report.ticketSummary.closed,
                        icon: Ticket,
                        tone: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
                      },
                      {
                        label: "Avg resolution",
                        value: `${report.ticketSummary.avgResolutionHours.toFixed(1)}h`,
                        icon: Timer,
                        tone: "bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary",
                      },
                    ] as const
                  ).map((item, index) => (
                    <motion.div
                      key={item.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.04, duration: 0.3 }}
                      whileHover={{ y: -2 }}
                      className={`${card} transition-shadow duration-300 hover:shadow-md`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-sans text-xs text-slate-500">{item.label}</p>
                          <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                            {item.value}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "grid size-9 place-items-center rounded-xl",
                            item.tone,
                          )}
                        >
                          <item.icon className="size-4" />
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            {showTicketCharts && report.ticketSummary && (
              <section className="grid gap-4 xl:grid-cols-3">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12, duration: 0.35 }}
                  className={`${card} xl:col-span-1`}
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                        Ticket status
                      </h3>
                      <p className="mt-0.5 font-sans text-xs text-slate-500">
                        Distribution for selected range
                      </p>
                    </div>
                    <ClipboardList className="size-4 text-steel dark:text-primary" />
                  </div>
                  {ticketTotal === 0 ? (
                    <EmptyChart text="No ticket activity in this range." />
                  ) : (
                    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                      <div className="relative h-[180px] w-full max-w-[180px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={statusDonut}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={48}
                              outerRadius={70}
                              paddingAngle={3}
                              stroke="none"
                              isAnimationActive
                              animationDuration={700}
                            >
                              {statusDonut.map((entry) => (
                                <Cell key={entry.key} fill={entry.color} />
                              ))}
                            </Pie>
                            <RechartsTooltip
                              {...donutTooltipProps}
                              content={({ active, payload }) => {
                                if (!active || !payload?.[0]) return null;
                                const row = payload[0].payload as (typeof statusDonut)[number];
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
                          <p className="font-sans text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                            {ticketTotal}
                          </p>
                          <p className="font-sans text-[10px] text-slate-500">events</p>
                        </div>
                      </div>
                      <ul className="w-full space-y-2">
                        {statusDonut.map((row) => (
                          <li
                            key={row.key}
                            className="flex items-center gap-2 font-sans text-xs text-slate-600 dark:text-slate-300"
                          >
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ background: row.color }}
                            />
                            <span className="min-w-0 flex-1 truncate">{row.name}</span>
                            <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {row.value}
                            </span>
                            <span className="w-10 text-right tabular-nums text-slate-400">
                              {row.percent}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18, duration: 0.35 }}
                  className={`${card} xl:col-span-2`}
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                        Tickets over time
                      </h3>
                      <p className="mt-0.5 font-sans text-xs text-slate-500">
                        Opened vs resolved ({from} → {to})
                      </p>
                    </div>
                    <BarChart3 className="size-4 text-steel dark:text-primary" />
                  </div>
                  {overTimeData.every((row) => row.opened === 0 && row.resolved === 0) ? (
                    <EmptyChart text="No ticket volume in this range." />
                  ) : (
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={overTimeData}
                          margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-border" />
                          <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            interval="preserveStartEnd"
                            minTickGap={28}
                            tick={{ fill: "currentColor", fontSize: 11 }}
                          />
                          <YAxis
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                            width={28}
                            tick={{ fill: "currentColor", fontSize: 11 }}
                          />
                          <RechartsTooltip
                            {...cartesianTooltipProps}
                            cursor={{ fill: "rgba(34, 76, 148, 0.06)" }}
                            content={({ active, payload, label }) => {
                              if (!active || !payload?.length) return null;
                              return (
                                <ChartTooltipShell>
                                  <p className="mb-1 font-medium">{String(label)}</p>
                                  {payload.map((entry) => (
                                    <p
                                      key={String(entry.dataKey)}
                                      className="text-slate-500 dark:text-slate-400"
                                    >
                                      <span
                                        className="mr-1.5 inline-block size-2 rounded-full"
                                        style={{ background: String(entry.color) }}
                                      />
                                      {entry.name}: {entry.value as number}
                                    </p>
                                  ))}
                                </ChartTooltipShell>
                              );
                            }}
                          />
                          <Legend
                            wrapperStyle={{ fontSize: 12 }}
                            formatter={(value) => (
                              <span className="text-slate-600 dark:text-slate-300">{value}</span>
                            )}
                          />
                          <Bar
                            dataKey="opened"
                            name="Opened"
                            fill={STATUS_COLORS.opened}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                            isAnimationActive
                            animationDuration={700}
                          />
                          <Bar
                            dataKey="resolved"
                            name="Resolved"
                            fill={STATUS_COLORS.resolved}
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                            isAnimationActive
                            animationDuration={700}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.24, duration: 0.35 }}
                  className={`${card} xl:col-span-3`}
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                        Staff solved count
                      </h3>
                      <p className="mt-0.5 font-sans text-xs text-slate-500">
                        Top solvers in the selected range
                      </p>
                    </div>
                    <UserRound className="size-4 text-steel dark:text-primary" />
                  </div>
                  {staffSolvedChart.length === 0 ? (
                    <EmptyChart text="No solved tickets attributed to staff yet." />
                  ) : (
                    <div
                      className="w-full"
                      style={{ height: Math.max(180, staffSolvedChart.length * 36 + 24) }}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={staffSolvedChart}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                        >
                          <XAxis
                            type="number"
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: "currentColor", fontSize: 11 }}
                          />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={72}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: "currentColor", fontSize: 11 }}
                          />
                          <RechartsTooltip
                            {...cartesianTooltipProps}
                            cursor={{ fill: "rgba(34, 76, 148, 0.06)" }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.[0]) return null;
                              const row = payload[0].payload as (typeof staffSolvedChart)[number];
                              return (
                                <ChartTooltipShell>
                                  <p className="font-medium">{row.fullName}</p>
                                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                                    {row.solved} ticket{row.solved === 1 ? "" : "s"} solved
                                  </p>
                                </ChartTooltipShell>
                              );
                            }}
                          />
                          <Bar
                            dataKey="solved"
                            fill="#f4b700"
                            radius={[0, 8, 8, 0]}
                            maxBarSize={18}
                            isAnimationActive
                            animationDuration={700}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </motion.div>
              </section>
            )}

            {type !== "WORK_LOGS" && (
              <section>
                <h2 className="mb-3 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Staff performance
                </h2>
                {report.staff.length === 0 ? (
                  <p className={`${card} text-sm text-slate-500`}>No DI staff found.</p>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
                          <tr>
                            <th className="px-4 py-3 font-medium">Staff</th>
                            <th className="px-4 py-3 font-medium">Solved</th>
                            <th className="px-4 py-3 font-medium">Avg hours</th>
                            <th className="px-4 py-3 font-medium">Reopen rate</th>
                            <th className="px-4 py-3 font-medium">Avg rating</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-border/60">
                          {[...report.staff]
                            .sort(
                              (a, b) =>
                                b.ticketsSolved - a.ticketsSolved ||
                                formatStaffCardName(a).localeCompare(formatStaffCardName(b)),
                            )
                            .map((row, index) => (
                              <motion.tr
                                key={row.userId}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: Math.min(index * 0.03, 0.3) }}
                                className="transition-colors hover:bg-muted/40"
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#071b3c] to-[#224c94] text-[11px] font-bold text-white">
                                      {initials(formatStaffCardName(row))}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                                        {formatStaffCardName(row)}
                                      </p>
                                      <p className="font-mono text-[11px] text-slate-500">
                                        {row.employeeId ? `ID ${row.employeeId}` : "—"}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span className="inline-flex min-w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                                    {row.ticketsSolved}
                                  </span>
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-200">
                                  {row.avgResolutionHours.toFixed(1)}
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-200">
                                  {row.reopenRate.toFixed(1)}%
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-200">
                                  {row.avgRating == null ? "—" : row.avgRating.toFixed(1)}
                                </td>
                              </motion.tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {report.workLogSummary && (
              <section>
                <h2 className="mb-3 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Work log summary
                </h2>
                <div className="mb-3 grid gap-3 sm:grid-cols-2">
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -2 }}
                    className={`${card} transition-shadow hover:shadow-md`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-sans text-xs text-slate-500">Total logs</p>
                        <p className="mt-2 font-sans text-2xl font-bold tracking-tight">
                          {report.workLogSummary.totalLogs}
                        </p>
                      </div>
                      <span className="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        <NotebookPen className="size-4" />
                      </span>
                    </div>
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 }}
                    whileHover={{ y: -2 }}
                    className={`${card} transition-shadow hover:shadow-md`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-sans text-xs text-slate-500">Hours logged</p>
                        <p className="mt-2 font-sans text-2xl font-bold tracking-tight">
                          {report.workLogSummary.totalHours.toFixed(1)}
                        </p>
                      </div>
                      <span className="grid size-9 place-items-center rounded-xl bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary">
                        <Clock3 className="size-4" />
                      </span>
                    </div>
                  </motion.div>
                </div>
                {report.workLogSummary.byType.length === 0 ? (
                  <p className={`${card} text-sm text-slate-500`}>No work logs in this range.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {report.workLogSummary.byType.map((row) => (
                      <div key={row.workType} className={`${card} min-w-[10rem] flex-1`}>
                        <StatusPill status={WORK_LOG_TYPE_LABELS[row.workType]} />
                        <p className="mt-2 text-sm font-medium">
                          {row.count} logs · {formatMinutesSpent(row.minutes)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {type === "BOTH" && (
              <section>
                <h2 className="mb-3 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Combined activity
                </h2>
                {report.activity.length === 0 ? (
                  <p className={`${card} text-sm text-slate-500`}>No activity in this range.</p>
                ) : (
                  <div className="space-y-2">
                    {report.activity.slice(0, 40).map((item, index) => {
                      const meta = ACTIVITY_META[item.kind];
                      const Icon = meta.icon;
                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: Math.min(index * 0.02, 0.4), duration: 0.25 }}
                          className={`${card} flex flex-wrap items-start gap-3`}
                        >
                          <span
                            className={cn(
                              "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border",
                              meta.tone,
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">{item.detail}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusPill status={meta.label} />
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-default font-sans text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                                  {formatRelativeTime(item.at)}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent
                                side="top"
                                className="bg-navy text-white dark:bg-primary"
                              >
                                {formatAssetDateTime(item.at)}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-border">
      <p className="font-sans text-sm text-slate-500">{text}</p>
    </div>
  );
}
