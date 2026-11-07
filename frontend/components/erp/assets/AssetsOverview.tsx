"use client";

import { motion } from "framer-motion";
import {
  Archive,
  Armchair,
  CheckCircle2,
  CircleDot,
  Laptop,
  Package,
  Pencil,
  Plus,
  PlusCircle,
  RotateCcw,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useMemo } from "react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ASSET_STATUS_LABELS,
  formatAssetDateTime,
  formatRelativeTime,
  type Asset,
  type AssetCategory,
  type AssetMovement,
  type AssetMovementType,
  type AssetStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const STATUS_CHART: Array<{
  key: AssetStatus;
  label: string;
  color: string;
}> = [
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
    icon: PlusCircle,
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    label: "Created",
  },
  UPDATED: {
    icon: Pencil,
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
    icon: CircleDot,
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
    label: "Status changed",
  },
  RETIRED: {
    icon: Archive,
    tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
    label: "Retired",
  },
};

const SUMMARY_TONES = {
  total: "bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary",
  available: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  assigned: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  repair: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  retired: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
} as const;

export function AssetsOverview({
  assets,
  movements,
  loading,
  scope,
  onAdd,
  onAssign,
  onRepair,
  onOpenAsset,
}: {
  assets: Asset[];
  movements: AssetMovement[];
  loading: boolean;
  scope: AssetCategory;
  onAdd: () => void;
  onAssign: () => void;
  onRepair: () => void;
  onOpenAsset: (asset: Asset) => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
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

  const statusChartData = useMemo(() => {
    const total = assets.length || 1;
    return STATUS_CHART.map((row) => {
      const value = counts[row.key];
      return {
        ...row,
        name: row.label,
        value,
        percent: Math.round((value / total) * 100),
      };
    }).filter((row) => row.value > 0 || assets.length === 0);
  }, [assets.length, counts]);

  const typeChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of activeAssets) {
      const type = asset.type?.trim() || "Other";
      map.set(type, (map.get(type) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, 8);
  }, [activeAssets]);

  const recent = useMemo(
    () => movements.filter((row) => row.asset?.category === scope).slice(0, 8),
    [movements, scope],
  );

  const cards = [
    {
      label: `Total ${noun}`,
      value: activeAssets.length,
      icon: scope === "IT" ? Laptop : Armchair,
      tone: SUMMARY_TONES.total,
      hint: "Excludes retired",
    },
    {
      label: "Available",
      value: counts.AVAILABLE,
      icon: CheckCircle2,
      tone: SUMMARY_TONES.available,
      hint: "Ready to assign",
    },
    {
      label: "Assigned",
      value: counts.ASSIGNED,
      icon: UserRound,
      tone: SUMMARY_TONES.assigned,
      hint: "With staff or dept",
    },
    {
      label: "Under repair",
      value: counts.UNDER_REPAIR,
      icon: Wrench,
      tone: SUMMARY_TONES.repair,
      hint: "In workshop",
    },
    {
      label: "Retired",
      value: counts.RETIRED,
      icon: Archive,
      tone: SUMMARY_TONES.retired,
      hint: "Soft-deleted",
    },
  ];

  const chartEmpty = !loading && assets.length === 0;
  const typeEmpty = !loading && typeChartData.length === 0;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {cards.map((card, index) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05, duration: 0.35 }}
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md dark:border-border dark:bg-card/90 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {loading ? "…" : card.value}
                  </p>
                  <p className="mt-1 font-sans text-[11px] text-slate-400">{card.hint}</p>
                </div>
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl",
                    card.tone,
                  )}
                >
                  <card.icon className="size-4.5" />
                </span>
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.35 }}
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            onClick={onAdd}
            className="btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="size-4" />
            Add asset
          </button>
          <button
            type="button"
            onClick={onAssign}
            className="btn-outline inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            <UserRound className="size-4" />
            Assign
          </button>
          <button
            type="button"
            onClick={onRepair}
            className="btn-outline inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            <Wrench className="size-4" />
            Record repair
          </button>
        </motion.div>

        <div className="grid gap-4 lg:grid-cols-2">
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.4 }}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Status distribution
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500">
                  All {noun} assets including retired
                </p>
              </div>
              <Package className="size-4 text-steel dark:text-primary" />
            </div>

            {loading ? (
              <div className="mt-6 h-[220px] animate-pulse rounded-xl bg-muted" />
            ) : chartEmpty ? (
              <EmptyChart text={`No ${noun} assets to chart yet.`} />
            ) : (
              <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                <div className="relative h-[200px] w-full max-w-[220px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={58}
                        outerRadius={82}
                        paddingAngle={3}
                        stroke="none"
                        isAnimationActive
                        animationDuration={700}
                      >
                        {statusChartData.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const row = payload[0].payload as (typeof statusChartData)[number];
                          return (
                            <div className="rounded-lg border border-slate-200 bg-card px-3 py-2 text-xs shadow-md dark:border-border">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {row.name}
                              </p>
                              <p className="mt-0.5 text-slate-500">
                                {row.value} · {row.percent}%
                              </p>
                            </div>
                          );
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <p className="font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {assets.length}
                    </p>
                    <p className="font-sans text-[11px] text-slate-500">total</p>
                  </div>
                </div>

                <ul className="w-full space-y-2.5">
                  {STATUS_CHART.map((row) => {
                    const value = counts[row.key];
                    const percent =
                      assets.length === 0 ? 0 : Math.round((value / assets.length) * 100);
                    return (
                      <li
                        key={row.key}
                        className="flex items-center gap-2.5 font-sans text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: row.color }}
                        />
                        <span className="min-w-0 flex-1 truncate">{row.label}</span>
                        <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {loading ? "…" : value}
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
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.4 }}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Assets by type
                </h2>
                <p className="mt-0.5 font-sans text-xs text-slate-500">
                  Active inventory (top {Math.min(8, typeChartData.length || 8)})
                </p>
              </div>
              <Laptop className="size-4 text-steel dark:text-primary" />
            </div>

            {loading ? (
              <div className="mt-6 h-[220px] animate-pulse rounded-xl bg-muted" />
            ) : typeEmpty ? (
              <EmptyChart text={`No active ${noun} types to chart yet.`} />
            ) : (
              <div className="mt-4 h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={typeChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      className="text-[11px]"
                      tick={{ fill: "currentColor" }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={88}
                      tickLine={false}
                      axisLine={false}
                      className="text-[11px]"
                      tick={{ fill: "currentColor" }}
                    />
                    <RechartsTooltip
                      cursor={{ fill: "rgba(34, 76, 148, 0.08)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.[0]) return null;
                        const row = payload[0].payload as { name: string; value: number };
                        return (
                          <div className="rounded-lg border border-slate-200 bg-card px-3 py-2 text-xs shadow-md dark:border-border">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {row.name}
                            </p>
                            <p className="mt-0.5 text-slate-500">
                              {row.value} asset{row.value === 1 ? "" : "s"}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      radius={[0, 8, 8, 0]}
                      fill="#224c94"
                      isAnimationActive
                      animationDuration={700}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </motion.section>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Recent activity
              </h2>
              <p className="mt-0.5 font-sans text-xs text-slate-500">
                Latest {noun} movements
              </p>
            </div>
            <RotateCcw className="size-4 text-steel dark:text-primary" />
          </div>

          {loading ? (
            <div className="mt-4 space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-border">
              No {noun} asset movements yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {recent.map((row, index) => {
                const match = assets.find((asset) => asset.id === row.assetId);
                const meta = MOVEMENT_META[row.type] ?? MOVEMENT_META.UPDATED;
                const Icon = meta.icon;
                return (
                  <motion.li
                    key={row.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(0.35 + index * 0.04, 0.7), duration: 0.3 }}
                  >
                    <button
                      type="button"
                      disabled={!match}
                      onClick={() => match && onOpenAsset(match)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border border-transparent px-2 py-2.5 text-left transition-colors",
                        match
                          ? "cursor-pointer hover:border-slate-200/80 hover:bg-muted/50 dark:hover:border-border"
                          : "cursor-default opacity-80",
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
                              <span className="font-sans text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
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
                      {match && <AssetStatusBadge status={match.status} />}
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </motion.section>
      </div>
    </TooltipProvider>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="mt-6 flex h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-border">
      <p className="font-sans text-sm text-slate-500">{text}</p>
    </div>
  );
}
