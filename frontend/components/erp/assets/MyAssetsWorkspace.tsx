"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Package } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { MyAssetDrawer } from "@/components/erp/assets/MyAssetDrawer";
import {
  AssetConditionBadge,
  AssetStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useAssets } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { currentAssignee, formatAssetDateTime, type Asset } from "@/lib/assets";
import { isStaffDashboard } from "@/lib/dashboard-view";

export function MyAssetsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const selectedId = searchParams.get("asset");

  const assetsQuery = useAssets({ userId: userId ?? undefined }, { enabled: Boolean(userId) });
  const assets = assetsQuery.data ?? [];
  const selected = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? null,
    [assets, selectedId],
  );

  useEffect(() => {
    if (!ready) return;
    if (!isStaffDashboard(view)) router.replace("/");
  }, [ready, router, view]);

  if (!ready || !isStaffDashboard(view)) return null;

  const openAsset = (asset: Asset) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set("asset", asset.id);
    router.push(`/my-assets?${next.toString()}`);
  };

  const closeAsset = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("asset");
    const query = next.toString();
    router.push(query ? `/my-assets?${query}` : "/my-assets");
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="My Assets">
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          IT and Non-IT items currently assigned to you. Temporary loans are marked clearly.
        </p>
      </PageHeader>

      {assetsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : assetsQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">Could not load your assets</p>
        </div>
      ) : assets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <Package className="mx-auto size-8 text-slate-400" />
          <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No assets are assigned to you
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500">
            Items issued by Digital Infrastructure or Admin & Logistics will appear here.
          </p>
        </div>
      ) : (
        <>
          <p className="mb-3 font-sans text-xs text-slate-500">
            {assets.length} assigned asset{assets.length === 1 ? "" : "s"}
          </p>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 md:block">
            <table className="min-w-[760px] w-full text-left">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
                <tr>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Assigned</th>
                  <th className="px-4 py-3 font-medium">Condition</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
                {assets.map((asset) => {
                  const assignee = currentAssignee(asset);
                  const temporary = Boolean(assignee?.isTemporary);
                  return (
                    <tr
                      key={asset.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openAsset(asset)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openAsset(asset);
                        }
                      }}
                      className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-muted/60 dark:border-border/60 dark:hover:bg-muted/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs text-slate-500">{asset.assetCode}</p>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{asset.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        {asset.type}
                        <span className="ml-1 text-xs text-slate-400">
                          · {asset.category === "IT" ? "IT" : "Non-IT"}
                        </span>
                      </td>
                      <td className="px-4 py-3">{formatAssetDateTime(assignee?.assignedAt)}</td>
                      <td className="px-4 py-3">
                        <AssetConditionBadge condition={asset.condition} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <AssetStatusBadge status={asset.status} />
                          {temporary && <StatusPill status="Temporary" />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {assets.map((asset) => {
              const assignee = currentAssignee(asset);
              const temporary = Boolean(assignee?.isTemporary);
              return (
                <motion.button
                  key={asset.id}
                  type="button"
                  onClick={() => openAsset(asset)}
                  whileTap={{ scale: 0.99 }}
                  className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md hover:bg-muted/50 dark:border-border dark:bg-card/90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-slate-500">{asset.assetCode}</p>
                      <p className="mt-1 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {asset.name}
                      </p>
                      <p className="mt-1 font-sans text-xs text-slate-500">
                        {asset.type} · {formatAssetDateTime(assignee?.assignedAt)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {temporary && <StatusPill status="Temporary" />}
                      <AssetConditionBadge condition={asset.condition} />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </>
      )}

      <AnimatePresence>
        {selected && <MyAssetDrawer key={selected.id} asset={selected} onClose={closeAsset} />}
      </AnimatePresence>
    </div>
  );
}
