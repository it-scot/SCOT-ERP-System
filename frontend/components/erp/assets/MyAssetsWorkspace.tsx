"use client";

import { motion } from "framer-motion";
import { Package, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { AssetTypeIcon } from "@/components/erp/assets/asset-type-icon";
import { MyAssetDrawer } from "@/components/erp/assets/MyAssetDrawer";
import { AssetConditionBadge } from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useAssets } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { currentAssignee, formatAssetDate, type Asset } from "@/lib/assets";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

type CategoryFilter = "ALL" | "IT" | "NON_IT";

export function MyAssetsWorkspace({
  embedded = false,
  basePath = "/my-assets",
}: {
  /** When true, omit the page header (used inside My Profile → Assets). */
  embedded?: boolean;
  /** List/detail URL base — `/my-assets` or `/profile` (with tab=assets). */
  basePath?: string;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const selectedId = searchParams.get("asset");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const onProfile = embedded || basePath === "/profile";

  const assetsQuery = useAssets({ userId: userId ?? undefined }, { enabled: Boolean(userId) });
  const assets = assetsQuery.data ?? [];
  const selected = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? null,
    [assets, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((asset) => {
      if (category !== "ALL" && asset.category !== category) return false;
      if (!q) return true;
      return (
        asset.assetCode.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        asset.type.toLowerCase().includes(q)
      );
    });
  }, [assets, category, search]);

  const itAssets = useMemo(
    () => filtered.filter((asset) => asset.category === "IT"),
    [filtered],
  );
  const nonItAssets = useMemo(
    () => filtered.filter((asset) => asset.category === "NON_IT"),
    [filtered],
  );

  useEffect(() => {
    if (!ready) return;
    if (!canAccessEmployeeSelfService(view)) {
      router.replace("/");
      return;
    }
    // Employee / HOD assets live under My Profile → Assets; keep deep links working.
    if (!embedded && (view === "EMPLOYEE" || view === "HOD")) {
      const next = new URLSearchParams();
      next.set("tab", "assets");
      const asset = searchParams.get("asset");
      if (asset) next.set("asset", asset);
      router.replace(`/profile?${next.toString()}`);
    }
  }, [embedded, ready, router, searchParams, view]);

  if (!ready || !canAccessEmployeeSelfService(view)) return null;
  if (!embedded && (view === "EMPLOYEE" || view === "HOD")) return null;

  const hrefFor = (assetId?: string | null) => {
    const next = new URLSearchParams();
    if (onProfile) next.set("tab", "assets");
    if (assetId) next.set("asset", assetId);
    const qs = next.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const openAsset = (asset: Asset) => {
    router.push(hrefFor(asset.id));
  };

  const closeAsset = () => {
    router.push(hrefFor(null));
  };

  const showGrouped = category === "ALL";

  return (
    <div className={cn(!embedded && "mx-auto max-w-7xl")}>
      {!embedded && (
        <PageHeader eyebrow={actor.workspace.eyebrow} title="My Assets">
          <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            IT and Non-IT items currently assigned to you. Temporary loans are marked clearly.
          </p>
        </PageHeader>
      )}

      {!assetsQuery.isLoading && !assetsQuery.isError && assets.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by code or name…"
              className="h-10 w-full rounded-xl border border-slate-200/80 bg-white/90 pl-9 pr-3 font-sans text-sm text-slate-800 outline-none ring-offset-background placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-muted p-1">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "IT", label: "IT" },
                { id: "NON_IT", label: "Non-IT" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-sans text-xs font-medium transition-colors cursor-pointer",
                  category === item.id
                    ? "bg-card text-slate-900 shadow-sm dark:text-slate-100"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {assetsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : assetsQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
            Could not load your assets
          </p>
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          title="No assets are assigned to you"
          description="Items issued by Digital Infrastructure or Admin & Logistics will appear here."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching assets"
          description="Try a different search or category filter."
        />
      ) : showGrouped ? (
        <div className="space-y-8">
          {itAssets.length > 0 && (
            <AssetSection
              title="IT assets"
              count={itAssets.length}
              assets={itAssets}
              onOpen={openAsset}
            />
          )}
          {nonItAssets.length > 0 && (
            <AssetSection
              title="Non-IT assets"
              count={nonItAssets.length}
              assets={nonItAssets}
              onOpen={openAsset}
            />
          )}
        </div>
      ) : (
        <AssetSection
          title={category === "IT" ? "IT assets" : "Non-IT assets"}
          count={filtered.length}
          assets={filtered}
          onOpen={openAsset}
        />
      )}

      <MyAssetDrawer asset={selected} onClose={closeAsset} />
    </div>
  );
}

function AssetSection({
  title,
  count,
  assets,
  onOpen,
}: {
  title: string;
  count: number;
  assets: Asset[];
  onOpen: (asset: Asset) => void;
}) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p className="font-sans text-xs text-slate-500">
          {count} item{count === 1 ? "" : "s"}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset, index) => (
          <AssetCard key={asset.id} asset={asset} index={index} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function AssetCard({
  asset,
  index,
  onOpen,
}: {
  asset: Asset;
  index: number;
  onOpen: (asset: Asset) => void;
}) {
  const assignee = currentAssignee(asset);
  const temporary = Boolean(assignee?.isTemporary);

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.28 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onOpen(asset)}
      className="group rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md cursor-pointer dark:border-border dark:bg-card/90"
    >
      <div className="flex items-start gap-3">
        <AssetTypeIcon type={asset.type} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-slate-500">{asset.assetCode}</p>
              <p className="mt-0.5 truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                {asset.name}
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">{asset.type}</p>
            </div>
            <StatusPill status={asset.category === "IT" ? "IT" : "Non-IT"} />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-border/60">
        <AssetConditionBadge condition={asset.condition} />
        {temporary && <StatusPill status="Temporary" />}
        <span className="ml-auto font-sans text-[11px] text-slate-400">
          Assigned {formatAssetDate(assignee?.assignedAt)}
        </span>
      </div>
    </motion.button>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70"
    >
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#071b3c]/10 to-[#224c94]/10 text-[#071b3c] dark:from-[#224c94]/30 dark:to-[#071b3c]/40 dark:text-slate-200">
        <Package className="size-7" />
      </span>
      <p className="mt-4 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">{title}</p>
      <p className="mt-1 font-sans text-xs text-slate-500">{description}</p>
    </motion.div>
  );
}
