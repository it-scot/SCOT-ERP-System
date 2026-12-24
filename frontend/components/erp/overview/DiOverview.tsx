"use client";

import { motion } from "framer-motion";
import {
  CheckCircle2,
  ClipboardList,
  FolderOpen,
  LifeBuoy,
  NotebookPen,
  RefreshCcw,
  Ticket,
  Timer,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from "recharts";
import { PageHeader } from "@/components/erp/AppShell";
import {
  ChartTooltipShell,
  donutTooltipProps,
} from "@/components/erp/charts/ChartTooltip";
import {
  OverviewEmptyChart,
  OverviewPanel,
  OverviewQuickLinks,
  OverviewSummaryCards,
  overviewCard,
} from "@/components/erp/overview/OverviewPrimitives";
import { OverviewBookingCalendar } from "@/components/erp/overview/OverviewBookingCalendar";
import { ScotNewsSection } from "@/components/erp/overview/ScotNewsSection";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartmentReport } from "@/hooks/use-di-reports";
import { useTicketSummary, useTickets } from "@/hooks/use-tickets";
import { useWorkLogs } from "@/hooks/use-work-logs";
import { formatAssetDateTime, formatRelativeTime } from "@/lib/assets";
import type { ReportActivityItem } from "@/lib/di-reports";
import {
  formatTicketDate,
  previewTicketMessage,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { last30DaysRange, thisMonthRange } from "@/lib/work-logs";
import { cn } from "@/lib/utils";

const STATUS_COLORS = {
  open: "#224c94",
  inProgress: "#0ea5e9",
  resolved: "#10b981",
  reopened: "#f59e0b",
  closed: "#071b3c",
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

export function DiOverview() {
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const monthRange = thisMonthRange();
  const glanceRange = last30DaysRange();

  const ticketSummary = useTicketSummary(actorUserId, "DI");
  const ticketsQuery = useTickets(
    actorUserId
      ? { actorUserId, actorRole: "DI", sort: "createdAt", order: "desc" }
      : null,
  );
  const workLogsQuery = useWorkLogs({
    actorUserId,
    actorRole: "DI",
    from: monthRange.from,
    to: monthRange.to,
  });
  const reportQuery = useDepartmentReport({
    actorUserId,
    actorRole: "DI",
    from: glanceRange.from,
    to: glanceRange.to,
    type: "BOTH",
  });

  const summary = ticketSummary.data;
  const loading =
    ticketSummary.isLoading || workLogsQuery.isLoading || reportQuery.isLoading;

  const statusDonut = useMemo(() => {
    if (!summary) return [];
    const rows = [
      { key: "open", name: "Open", value: summary.open, color: STATUS_COLORS.open },
      {
        key: "inProgress",
        name: "In progress",
        value: summary.inProgress,
        color: STATUS_COLORS.inProgress,
      },
      {
        key: "resolved",
        name: "Resolved",
        value: summary.resolved,
        color: STATUS_COLORS.resolved,
      },
      {
        key: "reopened",
        name: "Reopened",
        value: summary.reopened,
        color: STATUS_COLORS.reopened,
      },
      {
        key: "closed",
        name: "Closed",
        value: summary.closed,
        color: STATUS_COLORS.closed,
      },
    ];
    const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;
    return rows
      .map((row) => ({
        ...row,
        percent: Math.round((row.value / total) * 100),
      }))
      .filter((row) => row.value > 0);
  }, [summary]);

  const ticketTotal = summary
    ? summary.open +
      summary.inProgress +
      summary.resolved +
      summary.reopened +
      summary.closed
    : 0;

  const recentTickets = (ticketsQuery.data ?? [])
    .filter((ticket) =>
      ticket.status === "OPEN" ||
      ticket.status === "IN_PROGRESS" ||
      ticket.status === "REOPENED",
    )
    .slice(0, 5);

  const recentActivity = (reportQuery.data?.activity ?? []).slice(0, 8);
  const workLogHours =
    (workLogsQuery.data ?? []).reduce((sum, row) => sum + row.minutesSpent, 0) / 60;

  const cards = [
    {
      label: "Active queue",
      value: summary?.active ?? 0,
      icon: LifeBuoy,
      tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
      hint: "Open + in progress + reopened",
    },
    {
      label: "In progress",
      value: summary?.inProgress ?? 0,
      icon: Timer,
      tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
      hint: "Being worked now",
    },
    {
      label: "Resolved",
      value: summary?.resolved ?? 0,
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
      hint: "Awaiting feedback",
    },
    {
      label: "Work logs (month)",
      value: workLogsQuery.data?.length ?? 0,
      icon: NotebookPen,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
      hint: `${workLogHours.toFixed(1)}h logged`,
    },
    {
      label: "Closed",
      value: summary?.closed ?? 0,
      icon: Ticket,
      tone: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
      hint: "Completed tickets",
    },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader eyebrow={actor.workspace.eyebrow} title={actor.workspace.headerTitle}>
          <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            Quick glance at tickets and work logs. Open Reports for filters, charts, and PDF export.
          </p>
        </PageHeader>

        <OverviewSummaryCards cards={cards} loading={loading} />

        <OverviewQuickLinks
          links={[
            { href: "/helpdesk", label: "Open Helpdesk", primary: true },
            { href: "/work-log", label: "Work log" },
            { href: "/reports", label: "Department reports" },
            { href: "/assets", label: "IT Assets" },
            { href: "/approvals?tab=procurement", label: "Procurement" },
          ]}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <OverviewPanel
            title="Ticket status"
            subtitle="Live helpdesk distribution"
            icon={ClipboardList}
            delay={0.18}
          >
            {ticketSummary.isLoading ? (
              <div className="h-[200px] animate-pulse rounded-xl bg-muted" />
            ) : ticketTotal === 0 ? (
              <OverviewEmptyChart text="No tickets to chart yet." />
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
                    <p className="font-sans text-[10px] text-slate-500">tickets</p>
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
          </OverviewPanel>

          <OverviewPanel
            title="Active queue preview"
            subtitle="Top open / in-progress / reopened"
            icon={LifeBuoy}
            delay={0.24}
          >
            {ticketsQuery.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
                ))}
              </div>
            ) : recentTickets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-border">
                Queue is clear right now.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {recentTickets.map((ticket, index) => (
                  <motion.li
                    key={ticket.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(0.24 + index * 0.04, 0.55), duration: 0.25 }}
                  >
                    <Link
                      href={`/helpdesk?ticket=${ticket.id}`}
                      className="flex w-full items-start gap-3 rounded-xl border border-transparent px-2 py-2.5 transition-colors hover:border-slate-200/80 hover:bg-muted/50 dark:hover:border-border"
                    >
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                        <Ticket className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                          {ticket.title}
                        </p>
                        <p className="mt-0.5 truncate font-sans text-[11px] text-slate-500">
                          {ticket.ticketNo}
                          {ticket.lastMessage
                            ? ` · ${previewTicketMessage(ticket.lastMessage.body)}`
                            : " · No messages yet"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <StatusPill status={TICKET_STATUS_LABELS[ticket.status]} />
                        <span className="font-sans text-[10px] text-slate-400">
                          {formatTicketDate(ticket.updatedAt)}
                        </span>
                      </div>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            )}
            <div className="mt-3 text-right">
              <Link
                href="/helpdesk"
                className="font-sans text-xs font-medium text-steel hover:underline dark:text-primary"
              >
                View full queue →
              </Link>
            </div>
          </OverviewPanel>
        </div>

        <OverviewPanel
          title="Recent activity"
          subtitle="Tickets and work logs · last 30 days"
          icon={RefreshCcw}
          delay={0.3}
        >
          {reportQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : recentActivity.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-border">
              No recent ticket or work-log activity.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {recentActivity.map((item, index) => {
                const meta = ACTIVITY_META[item.kind];
                const Icon = meta.icon;
                return (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(0.3 + index * 0.03, 0.6), duration: 0.25 }}
                    className={cn(overviewCard, "flex flex-wrap items-start gap-3 !p-3")}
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
                          <span className="cursor-default font-sans text-xs text-slate-500">
                            {formatRelativeTime(item.at)}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="bg-navy text-white dark:bg-primary">
                          {formatAssetDateTime(item.at)}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 text-right">
            <Link
              href="/reports"
              className="font-sans text-xs font-medium text-steel hover:underline dark:text-primary"
            >
              Open detailed reports →
            </Link>
          </div>
        </OverviewPanel>
        <OverviewBookingCalendar />
        <ScotNewsSection />
      </div>
    </TooltipProvider>
  );
}
