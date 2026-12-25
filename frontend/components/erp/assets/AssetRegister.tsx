"use client";

import { motion } from "framer-motion";
import {
  Archive,
  Armchair,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  Laptop,
  Plus,
  Search,
  Shield,
  Tags,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  AssetConditionBadge,
  AssetStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { ExportAssetsExcelDialog } from "@/components/erp/assets/ExportAssetsExcelDialog";
import { ManageAssetTypesDialog } from "@/components/erp/assets/ManageAssetTypesDialog";
import { OverviewSummaryCards } from "@/components/erp/overview/OverviewPrimitives";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import {
  ASSET_STATUS_LABELS,
  ASSET_STATUSES,
  assetTypeOptions,
  assignmentLabel,
  currentAssignee,
  currentDepartmentLabel,
  type Asset,
  type AssetCategory,
  type AssetStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const SUMMARY_TONES = {
  total: "bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary",
  available: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  assigned: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  repair: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  retired: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200",
} as const;

const PAGE_SIZE = 15;
type SortKey = "assetCode" | "name" | "type" | "status";

export function AssetRegister({
  assets,
  loading,
  error,
  scope,
  actorUserId,
  onOpen,
  onAdd,
  onSealSearch,
}: {
  assets: Asset[];
  loading: boolean;
  error: boolean;
  scope: AssetCategory;
  actorUserId: string;
  onOpen: (asset: Asset) => void;
  onAdd: () => void;
  onSealSearch?: () => void;
}) {
  const typeOptions = assetTypeOptions(scope);
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const departmentsQuery = useDepartments();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [departmentId, setDepartmentId] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("assetCode");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [showRetired, setShowRetired] = useState(false);
  const [manageTypesOpen, setManageTypesOpen] = useState(false);
  const [exportExcelOpen, setExportExcelOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, type, departmentId, showRetired, assets]);

  const types = useMemo(() => {
    const extra = assets
      .map((asset) => asset.type)
      .filter((value) => !typeOptions.includes(value as (typeof typeOptions)[number]));
    return [...typeOptions, ...Array.from(new Set(extra))];
  }, [assets, typeOptions]);

  const matchesMeta = (asset: Asset) => {
    if (type !== "ALL" && asset.type !== type) return false;
    if (departmentId !== "ALL" && asset.currentDepartmentId !== departmentId) {
      return false;
    }
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return true;
    const assignee = currentAssignee(asset);
    const label = assignmentLabel(assignee);
    const location = currentDepartmentLabel(asset);
    return `${asset.assetCode} ${asset.name} ${asset.type} ${asset.serialNumber} ${asset.brand} ${label} ${location}`
      .toLowerCase()
      .includes(q);
  };

  const filtered = useMemo(() => {
    return assets.filter((asset) => {
      if (!showRetired && status !== "RETIRED" && asset.status === "RETIRED") {
        return false;
      }
      if (status !== "ALL" && asset.status !== status) return false;
      return matchesMeta(asset);
    });
  }, [assets, debouncedSearch, departmentId, showRetired, status, type]);

  const summary = useMemo(() => {
    const counts: Record<AssetStatus, number> = {
      AVAILABLE: 0,
      ASSIGNED: 0,
      UNDER_REPAIR: 0,
      RETIRED: 0,
    };
    for (const asset of filtered) {
      counts[asset.status] += 1;
    }
    // Keep Retired visible when the table hides retired rows.
    if (!showRetired && status === "ALL") {
      counts.RETIRED = assets.filter(
        (asset) => asset.status === "RETIRED" && matchesMeta(asset),
      ).length;
    }
    const total =
      status === "RETIRED"
        ? filtered.length
        : filtered.filter((asset) => asset.status !== "RETIRED").length;
    return { total, counts };
  }, [assets, debouncedSearch, departmentId, filtered, showRetired, status, type]);

  const summaryCards: Array<{
    label: string;
    value: number;
    icon: LucideIcon;
    tone: string;
  }> = [
    {
      label: "Total",
      value: summary.total,
      icon: scope === "IT" ? Laptop : Armchair,
      tone: SUMMARY_TONES.total,
    },
    {
      label: "Assigned",
      value: summary.counts.ASSIGNED,
      icon: UserRound,
      tone: SUMMARY_TONES.assigned,
    },
    {
      label: "Available",
      value: summary.counts.AVAILABLE,
      icon: CheckCircle2,
      tone: SUMMARY_TONES.available,
    },
    {
      label: "Under Repair",
      value: summary.counts.UNDER_REPAIR,
      icon: Wrench,
      tone: SUMMARY_TONES.repair,
    },
    {
      label: "Retired",
      value: summary.counts.RETIRED,
      icon: Archive,
      tone: SUMMARY_TONES.retired,
    },
  ];

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      return String(a[sortKey]).localeCompare(String(b[sortKey])) * dir;
    });
    return copy;
  }, [filtered, sortDir, sortKey]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-16 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">Could not load {noun} assets</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <OverviewSummaryCards cards={summaryCards} columnsClassName="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search code, name, serial…"
            className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-xs outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          aria-label="Filter by status"
        >
          <option value="ALL">All statuses</option>
          {ASSET_STATUSES.map((value) => (
            <option key={value} value={value}>
              {ASSET_STATUS_LABELS[value as AssetStatus]}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(event) => setType(event.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          aria-label="Filter by type"
        >
          <option value="ALL">All types</option>
          {types.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
          disabled={departmentsQuery.isLoading}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 sm:w-auto sm:max-w-[200px]"
          aria-label="Filter by department"
        >
          <option value="ALL">All Departments</option>
          {(departmentsQuery.data ?? [])
            .filter((department) => department.isActive)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
        </select>
        <label
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors",
            showRetired
              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              : "border-slate-200 bg-card text-slate-700 hover:bg-muted dark:border-border dark:text-slate-200",
          )}
        >
          <input
            type="checkbox"
            checked={showRetired}
            onChange={(event) => setShowRetired(event.target.checked)}
            className="sr-only"
          />
          <Archive className="size-3.5" />
          Show retired
        </label>
        {onSealSearch && (
          <button
            type="button"
            onClick={onSealSearch}
            className="btn-outline inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Shield className="size-3.5" /> Seal search
          </button>
        )}
        <button
          type="button"
          onClick={() => setExportExcelOpen(true)}
          className="btn-outline inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Export Excel
        </button>
        <button
          type="button"
          onClick={() => setManageTypesOpen(true)}
          className="btn-outline inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <Tags className="size-3.5" /> Manage types
        </button>
        <button
          type="button"
          onClick={onAdd}
          className="btn-primary ml-auto inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] sm:ml-0 cursor-pointer"
        >
          <Plus className="size-3.5" /> Add asset
        </button>
      </div>

      <ManageAssetTypesDialog
        open={manageTypesOpen}
        scope={scope}
        actorUserId={actorUserId}
        onClose={() => setManageTypesOpen(false)}
      />
      <p className="font-sans text-xs text-slate-500">{filtered.length} {noun} asset{filtered.length === 1 ? "" : "s"}</p>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">No {noun} assets match these filters</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 md:block">
            <div className="overflow-x-auto">
              <table className="min-w-[960px] w-full text-left">
                <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
                  <tr>
                    <SortHead label="Asset code" active={sortKey === "assetCode"} onClick={() => toggleSort("assetCode")} />
                    <SortHead label="Name" active={sortKey === "name"} onClick={() => toggleSort("name")} />
                    <SortHead label="Type" active={sortKey === "type"} onClick={() => toggleSort("type")} />
                    <th className="px-4 py-3 font-medium">Serial</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Assigned to</th>
                    <SortHead label="Status" active={sortKey === "status"} onClick={() => toggleSort("status")} />
                    <th className="px-4 py-3 font-medium">Condition</th>
                    <th className="w-12 px-2 py-3"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
                  {rows.map((row) => {
                    const assignee = currentAssignee(row);
                    return (
                      <tr
                        key={row.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpen(row)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onOpen(row);
                          }
                        }}
                        className="cursor-pointer border-b border-slate-100 last:border-0 transition-colors hover:bg-muted/60 dark:border-border/60 dark:hover:bg-muted/40"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {row.assetCode}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                        <td className="px-4 py-3">{row.type}</td>
                        <td className="px-4 py-3">
                          <code className="rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[11px]">{row.serialNumber}</code>
                        </td>
                        <td className="px-4 py-3">{currentDepartmentLabel(row)}</td>
                        <td className="px-4 py-3">{assignmentLabel(assignee)}</td>
                        <td className="px-4 py-3">
                          <AssetStatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3">
                          <AssetConditionBadge condition={row.condition} />
                        </td>
                        <td className="px-2 py-3 text-right">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpen(row);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-muted hover:text-navy dark:hover:text-gold"
                          >
                            View
                            <ChevronRight className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-3 md:hidden">
            {rows.map((row) => {
              const assignee = currentAssignee(row);
              return (
                <motion.button
                  key={row.id}
                  type="button"
                  onClick={() => onOpen(row)}
                  whileTap={{ scale: 0.99 }}
                  className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md hover:bg-muted/50 dark:border-border dark:bg-card/90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-slate-500">{row.assetCode}</p>
                      <p className="mt-1 truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">{row.name}</p>
                      <p className="mt-1 break-words font-sans text-xs text-slate-500">
                        {row.type} · {currentDepartmentLabel(row)}
                        {assignee ? ` · ${assignmentLabel(assignee)}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0">
                      <AssetStatusBadge status={row.status} />
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="h-8 rounded-lg border bg-card px-3 text-xs disabled:opacity-50">
            Previous
          </button>
          <span className="font-sans text-xs text-slate-500">
            {currentPage} / {pageCount}
          </span>
          <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="h-8 rounded-lg border bg-card px-3 text-xs disabled:opacity-50">
            Next
          </button>
        </div>
      )}

      <ExportAssetsExcelDialog
        open={exportExcelOpen}
        scope={scope}
        assets={assets}
        initialType={type}
        onClose={() => setExportExcelOpen(false)}
      />
    </div>
  );
}

function SortHead({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <th className="px-4 py-3 font-medium">
      <button
        type="button"
        onClick={onClick}
        className={cn("hover:text-slate-800 dark:hover:text-slate-200", active && "text-slate-800 dark:text-slate-100")}
      >
        {label}
      </button>
    </th>
  );
}
