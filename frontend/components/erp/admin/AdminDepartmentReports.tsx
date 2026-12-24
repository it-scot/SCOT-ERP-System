"use client";

import { motion } from "framer-motion";
import {
  Armchair,
  BarChart3,
  CheckCircle2,
  Download,
  LifeBuoy,
  Package,
  UserRound,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { StatusPill } from "@/components/erp/StatusPill";
import { useAssetMovements, useAssets, useProcurement } from "@/hooks/use-assets";
import { useSettings } from "@/hooks/use-settings";
import { downloadAssetReportPdf } from "@/lib/asset-report-pdf";
import {
  ASSET_STATUS_LABELS,
  formatAssetDateTime,
  PROCUREMENT_STATUS_LABELS,
  type AssetStatus,
  type ProcurementStatus,
} from "@/lib/assets";
import {
  last30DaysRange,
  thisMonthRange,
  thisWeekRange,
} from "@/lib/work-logs";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

const card =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

const STATUS_COLORS: Record<AssetStatus, string> = {
  AVAILABLE: "#10b981",
  ASSIGNED: "#224c94",
  UNDER_REPAIR: "#f59e0b",
  RETIRED: "#94a3b8",
};

const PROCUREMENT_COLORS: Partial<Record<ProcurementStatus, string>> = {
  PENDING: "#f59e0b",
  QUOTATIONS_ADDED: "#224c94",
  SENT_TO_DI: "#0ea5e9",
  VERIFIED_BY_DI: "#10b981",
  PENDING_COO: "#f4b700",
  APPROVED_BY_COO: "#071b3c",
  PURCHASED: "#224c94",
  HANDED_OVER: "#64748b",
  REJECTED: "#f43f5e",
};

function inRange(iso: string, from: string, to: string) {
  const day = iso.slice(0, 10);
  return day >= from && day <= to;
}

export function AdminDepartmentReports() {
  const initial = last30DaysRange();
  const [preset, setPreset] = useState<"week" | "month" | "days30" | "custom">("days30");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [exporting, setExporting] = useState(false);
  const settingsQuery = useSettings();

  const assetsQuery = useAssets({ category: "NON_IT" });
  const movementsQuery = useAssetMovements();
  const procurementQuery = useProcurement();

  const assets = assetsQuery.data ?? [];
  const movements = useMemo(
    () =>
      (movementsQuery.data ?? []).filter(
        (row) =>
          row.asset?.category === "NON_IT" && inRange(row.createdAt, from, to),
      ),
    [from, movementsQuery.data, to],
  );
  const procurements = useMemo(
    () =>
      (procurementQuery.data ?? []).filter((row) =>
        inRange(row.createdAt, from, to),
      ),
    [from, procurementQuery.data, to],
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

  const activeAssets = assets.filter((asset) => asset.status !== "RETIRED");
  const openProcurement = (procurementQuery.data ?? []).filter((row) => {
    if (row.status === "HANDED_OVER" || row.status === "REJECTED") return false;
    if (row.category === "NON_IT" && row.status === "PURCHASED") return false;
    return true;
  }).length;

  const statusDonut = useMemo(() => {
    const total = assets.length || 1;
    return (Object.keys(STATUS_COLORS) as AssetStatus[])
      .map((key) => ({
        key,
        name: ASSET_STATUS_LABELS[key],
        value: counts[key],
        percent: Math.round((counts[key] / total) * 100),
        color: STATUS_COLORS[key],
      }))
      .filter((row) => row.value > 0);
  }, [assets.length, counts]);

  const typeChart = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of activeAssets) {
      const type = asset.type?.trim() || "Other";
      map.set(type, (map.get(type) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, 10);
  }, [activeAssets]);

  const procurementChart = useMemo(() => {
    const map = new Map<ProcurementStatus, number>();
    for (const row of procurements) {
      map.set(row.status, (map.get(row.status) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([status, value]) => ({
        status,
        name: PROCUREMENT_STATUS_LABELS[status],
        value,
        color: PROCUREMENT_COLORS[status] ?? "#224c94",
      }))
      .sort((a, b) => b.value - a.value);
  }, [procurements]);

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

  const exportPdf = async () => {
    setExporting(true);
    try {
      await downloadAssetReportPdf({
        title: "Admin & Logistics Department Report",
        filename: ["scot", "admin", "department-report"],
        filters: [`From ${from}`, `To ${to}`],
        columns: ["Metric", "Value"],
        rows: [
          ["Active Non-IT assets", String(activeAssets.length)],
          ["Available", String(counts.AVAILABLE)],
          ["Assigned", String(counts.ASSIGNED)],
          ["Under repair", String(counts.UNDER_REPAIR)],
          ["Retired", String(counts.RETIRED)],
          ["Open procurement (live)", String(openProcurement)],
          ["Movements in range", String(movements.length)],
          ["Procurement events in range", String(procurements.length)],
          ...typeChart.map((row) => [`Type · ${row.name}`, String(row.value)]),
          ...procurementChart.map((row) => [
            `Procurement · ${row.name}`,
            String(row.value),
          ]),
        ],
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("Report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export PDF");
    } finally {
      setExporting(false);
    }
  };

  const loading =
    assetsQuery.isLoading || movementsQuery.isLoading || procurementQuery.isLoading;

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
        <BarChart3 className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
        Detailed Admin & Logistics analysis. Date filters drive movement and procurement charts,
        tables, and the PDF. Live asset status is current inventory.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={exporting || loading}
          onClick={() => void exportPdf()}
          className="btn-primary flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
        >
          <Download className="size-3.5" />
          {exporting ? "Preparing PDF…" : "Download PDF"}
        </button>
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
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(
              [
                {
                  label: "Active assets",
                  value: activeAssets.length,
                  icon: Armchair,
                  tone: "bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary",
                },
                {
                  label: "Available",
                  value: counts.AVAILABLE,
                  icon: CheckCircle2,
                  tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
                },
                {
                  label: "Assigned",
                  value: counts.ASSIGNED,
                  icon: UserRound,
                  tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
                },
                {
                  label: "Under repair",
                  value: counts.UNDER_REPAIR,
                  icon: Wrench,
                  tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
                },
                {
                  label: "Open procurement",
                  value: openProcurement,
                  icon: LifeBuoy,
                  tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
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
                  <span className={cn("grid size-9 place-items-center rounded-xl", item.tone)}>
                    <item.icon className="size-4" />
                  </span>
                </div>
              </motion.div>
            ))}
          </div>

          <section className="grid gap-4 xl:grid-cols-3">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className={`${card} xl:col-span-1`}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Asset status
                  </h3>
                  <p className="mt-0.5 font-sans text-xs text-slate-500">Live Non-IT inventory</p>
                </div>
                <Package className="size-4 text-steel dark:text-primary" />
              </div>
              {assets.length === 0 ? (
                <EmptyChart text="No assets to chart." />
              ) : (
                <div className="flex flex-col items-center gap-4 sm:flex-row">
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
                      <p className="font-sans text-xl font-bold tracking-tight">{assets.length}</p>
                      <p className="font-sans text-[10px] text-slate-500">total</p>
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
                        <span className="tabular-nums font-semibold">{row.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              className={`${card} xl:col-span-2`}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Assets by type
                  </h3>
                  <p className="mt-0.5 font-sans text-xs text-slate-500">Active inventory breakdown</p>
                </div>
                <BarChart3 className="size-4 text-steel dark:text-primary" />
              </div>
              {typeChart.length === 0 ? (
                <EmptyChart text="No active asset types." />
              ) : (
                <div
                  className="w-full"
                  style={{ height: Math.max(180, typeChart.length * 36 + 24) }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={typeChart} layout="vertical" margin={{ left: 4, right: 16 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        className="stroke-slate-200 dark:stroke-border"
                      />
                      <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={88}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11 }}
                      />
                      <RechartsTooltip
                        {...cartesianTooltipProps}
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const row = payload[0].payload as (typeof typeChart)[number];
                          return (
                            <ChartTooltipShell>
                              <p className="font-medium">{row.name}</p>
                              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                                {row.value} assets
                              </p>
                            </ChartTooltipShell>
                          );
                        }}
                      />
                      <Bar dataKey="value" fill="#224c94" radius={[0, 8, 8, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </motion.div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className={card}
            >
              <h3 className="mb-1 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Procurement in range
              </h3>
              <p className="mb-3 font-sans text-xs text-slate-500">
                Requests created {from} → {to}
              </p>
              {procurementChart.length === 0 ? (
                <EmptyChart text="No procurement activity in this range." />
              ) : (
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={procurementChart} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        className="stroke-slate-200 dark:stroke-border"
                      />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
                      <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11 }} />
                      <RechartsTooltip
                        {...cartesianTooltipProps}
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const row = payload[0].payload as (typeof procurementChart)[number];
                          return (
                            <ChartTooltipShell>
                              <p className="font-medium">{row.name}</p>
                              <p className="mt-0.5 text-slate-500 dark:text-slate-400">{row.value}</p>
                            </ChartTooltipShell>
                          );
                        }}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36}>
                        {procurementChart.map((entry) => (
                          <Cell key={entry.status} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 }}
              className={card}
            >
              <h3 className="mb-1 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Movement summary
              </h3>
              <p className="mb-3 font-sans text-xs text-slate-500">
                {movements.length} Non-IT movement{movements.length === 1 ? "" : "s"} in range
              </p>
              <div className="space-y-2">
                {movements.slice(0, 8).map((row) => (
                  <div
                    key={row.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2 dark:border-border/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-sans text-sm text-slate-800 dark:text-slate-100">
                        {row.description}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {row.asset?.assetCode ?? "Asset"}
                      </p>
                    </div>
                    <span className="shrink-0 font-sans text-[11px] text-slate-400">
                      {formatAssetDateTime(row.createdAt)}
                    </span>
                  </div>
                ))}
                {movements.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-border">
                    No movements in this range.
                  </p>
                )}
              </div>
            </motion.div>
          </section>

          <section>
            <h2 className="mb-3 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Procurement detail
            </h2>
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
                    <tr>
                      <th className="px-4 py-3 font-medium">Request</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Qty</th>
                      <th className="px-4 py-3 font-medium">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-border/60">
                    {procurements.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          No procurement rows in this range.
                        </td>
                      </tr>
                    ) : (
                      procurements.slice(0, 40).map((row) => (
                        <tr key={row.id} className="hover:bg-muted/40">
                          <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                            {row.title}
                          </td>
                          <td className="px-4 py-3">
                            <StatusPill status={PROCUREMENT_STATUS_LABELS[row.status]} />
                          </td>
                          <td className="px-4 py-3 tabular-nums">{row.quantity}</td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatAssetDateTime(row.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-border">
      <p className="font-sans text-sm text-slate-500">{text}</p>
    </div>
  );
}
