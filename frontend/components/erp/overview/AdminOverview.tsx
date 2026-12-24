"use client";

import { motion } from "framer-motion";
import {
  Archive,
  Armchair,
  CheckCircle2,
  ClipboardList,
  LifeBuoy,
  Package,
  RotateCcw,
  UserRound,
  Wrench,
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
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import {
  ChartTooltipShell,
  donutTooltipProps,
} from "@/components/erp/charts/ChartTooltip";
import {
  OverviewEmptyChart,
  OverviewPanel,
  OverviewQuickLinks,
  OverviewSummaryCards,
} from "@/components/erp/overview/OverviewPrimitives";
import { OverviewBookingCalendar } from "@/components/erp/overview/OverviewBookingCalendar";
import { ScotNewsSection } from "@/components/erp/overview/ScotNewsSection";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAssetMovements, useAssets, useProcurement } from "@/hooks/use-assets";
import {
  ASSET_STATUS_LABELS,
  formatAssetDateTime,
  formatRelativeTime,
  type AssetMovementType,
  type AssetStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const STATUS_CHART: Array<{ key: AssetStatus; label: string; color: string }> = [
  { key: "AVAILABLE", label: ASSET_STATUS_LABELS.AVAILABLE, color: "#10b981" },
  { key: "ASSIGNED", label: ASSET_STATUS_LABELS.ASSIGNED, color: "#224c94" },
  { key: "UNDER_REPAIR", label: ASSET_STATUS_LABELS.UNDER_REPAIR, color: "#f59e0b" },
  { key: "RETIRED", label: ASSET_STATUS_LABELS.RETIRED, color: "#94a3b8" },
];

const MOVEMENT_META: Record<
  AssetMovementType,
  { icon: LucideIcon; tone: string; label: string }
> = {
  CREATED: {
    icon: Package,
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    label: "Created",
  },
  UPDATED: {
    icon: ClipboardList,
    tone: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-700",
    label: "Updated",
  },
  ASSIGNED: {
    icon: UserRound,
    tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    label: "Assigned",
  },
  RETURNED: {
    icon: RotateCcw,
    tone: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
    label: "Returned",
  },
  REPAIR_OPENED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Repair opened",
  },
  REPAIR_UPDATED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Repair updated",
  },
  STATUS_CHANGED: {
    icon: ClipboardList,
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
    label: "Status changed",
  },
  RETIRED: {
    icon: Archive,
    tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
    label: "Retired",
  },
};

export function AdminOverview() {
  const actor = useDashboardActor();
  const assetsQuery = useAssets({ category: "NON_IT" });
  const movementsQuery = useAssetMovements();
  const procurementQuery = useProcurement();

  const assets = assetsQuery.data ?? [];
  const activeAssets = useMemo(
    () => assets.filter((asset) => asset.status !== "RETIRED"),
    [assets],
  );

  const counts = useMemo(() => {
    const byStatus: Record<AssetStatus, number> = {
      AVAILABLE: 0,
      ASSIGNED: 0,
      UNDER_REPAIR: 0,
      RETIRED: 0,
    };
    for (const asset of assets) {
      byStatus[asset.status] += 1;
    }
    return byStatus;
  }, [assets]);

  const openProcurement = (procurementQuery.data ?? []).filter(
    (request) => request.status !== "HANDED_OVER" && request.status !== "REJECTED",
  ).length;

  const statusDonut = useMemo(() => {
    const total = assets.length || 1;
    return STATUS_CHART.map((row) => {
      const value = counts[row.key];
      return {
        ...row,
        name: row.label,
        value,
        percent: Math.round((value / total) * 100),
      };
    }).filter((row) => row.value > 0);
  }, [assets.length, counts]);

  const recent = useMemo(
    () =>
      (movementsQuery.data ?? [])
        .filter((row) => row.asset?.category === "NON_IT")
        .slice(0, 8),
    [movementsQuery.data],
  );

  const loading =
    assetsQuery.isLoading || movementsQuery.isLoading || procurementQuery.isLoading;

  const cards = [
    {
      label: "Non-IT assets",
      value: activeAssets.length,
      icon: Armchair,
      tone: "bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary",
      hint: "Excludes retired",
    },
    {
      label: "Available",
      value: counts.AVAILABLE,
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
      hint: "Ready to assign",
    },
    {
      label: "Assigned",
      value: counts.ASSIGNED,
      icon: UserRound,
      tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
      hint: "With staff or dept",
    },
    {
      label: "Under repair",
      value: counts.UNDER_REPAIR,
      icon: Wrench,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
      hint: "In workshop",
    },
    {
      label: "Open procurement",
      value: openProcurement,
      icon: LifeBuoy,
      tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
      hint: "Active purchase requests",
    },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader eyebrow={actor.workspace.eyebrow} title={actor.workspace.headerTitle}>
          <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            Quick glance at Non-IT assets and procurement. Open Reports for filters, tables, and PDF
            export.
          </p>
        </PageHeader>

        <OverviewSummaryCards cards={cards} loading={loading} />

        <OverviewQuickLinks
          links={[
            { href: "/inventory", label: "Non-IT Assets", primary: true },
            { href: "/approvals?tab=procurement", label: "Procurement" },
            { href: "/reports", label: "Reports" },
            { href: "/helpdesk", label: "Helpdesk" },
            { href: "/staff", label: "Staff directory" },
          ]}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <OverviewPanel
            title="Asset status"
            subtitle="Non-IT inventory distribution"
            icon={Package}
            delay={0.18}
          >
            {assetsQuery.isLoading ? (
              <div className="h-[200px] animate-pulse rounded-xl bg-muted" />
            ) : assets.length === 0 ? (
              <OverviewEmptyChart text="No Non-IT assets to chart yet." />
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
                      {assets.length}
                    </p>
                    <p className="font-sans text-[10px] text-slate-500">total</p>
                  </div>
                </div>
                <ul className="w-full space-y-2">
                  {STATUS_CHART.map((row) => {
                    const value = counts[row.key];
                    const percent =
                      assets.length === 0 ? 0 : Math.round((value / assets.length) * 100);
                    return (
                      <li
                        key={row.key}
                        className="flex items-center gap-2 font-sans text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: row.color }}
                        />
                        <span className="min-w-0 flex-1 truncate">{row.label}</span>
                        <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {value}
                        </span>
                        <span className="w-10 text-right tabular-nums text-slate-400">
                          {percent}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </OverviewPanel>

          <OverviewPanel
            title="Procurement pulse"
            subtitle="Open purchase requests by status"
            icon={LifeBuoy}
            delay={0.24}
          >
            {procurementQuery.isLoading ? (
              <div className="h-[200px] animate-pulse rounded-xl bg-muted" />
            ) : (
              <ProcurementPulse
                openCount={openProcurement}
                total={(procurementQuery.data ?? []).length}
                loading={procurementQuery.isLoading}
              />
            )}
          </OverviewPanel>
        </div>

        <OverviewPanel
          title="Recent activity"
          subtitle="Latest Non-IT asset movements"
          icon={RotateCcw}
          delay={0.3}
        >
          {movementsQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-border">
              No Non-IT asset movements yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {recent.map((row, index) => {
                const match = assets.find((asset) => asset.id === row.assetId);
                const meta = MOVEMENT_META[row.type] ?? MOVEMENT_META.UPDATED;
                const Icon = meta.icon;
                return (
                  <motion.li
                    key={row.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(0.3 + index * 0.03, 0.6), duration: 0.25 }}
                  >
                    <Link
                      href={match ? `/inventory?asset=${match.id}` : "/inventory"}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border border-transparent px-2 py-2.5 text-left transition-colors",
                        "hover:border-slate-200/80 hover:bg-muted/50 dark:hover:border-border",
                      )}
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
                        <p className="font-sans text-sm text-slate-800 dark:text-slate-100">
                          {row.description}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-[11px] text-slate-500">
                            {row.asset?.assetCode ?? "Asset"}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
                            {meta.label}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="font-sans text-[11px] text-slate-400">
                                {formatRelativeTime(row.createdAt)}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              className="bg-navy text-white dark:bg-primary"
                            >
                              {formatAssetDateTime(row.createdAt)}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                      {match ? <AssetStatusBadge status={match.status} /> : null}
                    </Link>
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

function ProcurementPulse({
  openCount,
  total,
  loading,
}: {
  openCount: number;
  total: number;
  loading: boolean;
}) {
  const closed = Math.max(0, total - openCount);
  const rows = [
    { name: "Open", value: openCount, color: "#224c94" },
    { name: "Closed / rejected", value: closed, color: "#94a3b8" },
  ].filter((row) => row.value > 0);
  const chartTotal = rows.reduce((sum, row) => sum + row.value, 0);

  if (loading) {
    return <div className="h-[200px] animate-pulse rounded-xl bg-muted" />;
  }

  if (chartTotal === 0) {
    return <OverviewEmptyChart text="No procurement requests yet." />;
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-[180px] w-full max-w-[180px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="name"
              innerRadius={48}
              outerRadius={70}
              paddingAngle={3}
              stroke="none"
              isAnimationActive
              animationDuration={700}
            >
              {rows.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <RechartsTooltip
              {...donutTooltipProps}
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const row = payload[0].payload as (typeof rows)[number];
                return (
                  <ChartTooltipShell>
                    <p className="font-medium">{row.name}</p>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">{row.value}</p>
                  </ChartTooltipShell>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="font-sans text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {openCount}
          </p>
          <p className="font-sans text-[10px] text-slate-500">open</p>
        </div>
      </div>
      <ul className="w-full space-y-2">
        {rows.map((row) => (
          <li
            key={row.name}
            className="flex items-center gap-2 font-sans text-xs text-slate-600 dark:text-slate-300"
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {row.value}
            </span>
          </li>
        ))}
        <li className="pt-2 font-sans text-xs text-slate-500">
          {total} total request{total === 1 ? "" : "s"} on record
        </li>
      </ul>
    </div>
  );
}
