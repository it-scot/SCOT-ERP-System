"use client";

import { Armchair, Laptop, Plus, RotateCcw, Wrench } from "lucide-react";
import { AssetStatusBadge } from "@/components/erp/assets/AssetStatusBadge";
import {
  formatAssetDateTime,
  type Asset,
  type AssetCategory,
  type AssetMovement,
} from "@/lib/assets";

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
  const activeAssets = assets.filter((asset) => asset.status !== "RETIRED");
  const assigned = activeAssets.filter((asset) => asset.status === "ASSIGNED").length;
  const available = activeAssets.filter((asset) => asset.status === "AVAILABLE").length;
  const repair = activeAssets.filter((asset) => asset.status === "UNDER_REPAIR").length;
  const recent = movements.filter((row) => row.asset?.category === scope).slice(0, 8);
  const noun = scope === "IT" ? "IT" : "Non-IT";

  const cards = [
    { label: `Total ${noun} assets`, value: activeAssets.length, icon: scope === "IT" ? Laptop : Armchair },
    { label: "Assigned", value: assigned, icon: RotateCcw },
    { label: "Available", value: available, icon: Plus },
    { label: "Under repair", value: repair, icon: Wrench },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
          >
            <div className="flex items-center gap-2 font-sans text-xs text-slate-500 dark:text-slate-400">
              <card.icon className="size-3.5" />
              {card.label}
            </div>
            <div className="mt-3 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {loading ? "…" : card.value}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
        >
          <Plus className="size-4" /> Add asset
        </button>
        <button
          type="button"
          onClick={onAssign}
          className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 text-sm font-medium hover:bg-muted dark:border-border"
        >
          Assign
        </button>
        <button
          type="button"
          onClick={onRepair}
          className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 text-sm font-medium hover:bg-muted dark:border-border"
        >
          Record repair
        </button>
      </div>

      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <h2 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Recent activity</h2>
        {loading ? (
          <div className="mt-3 space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-10 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-slate-500">No {noun} asset movements yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-border/60">
            {recent.map((row) => {
              const match = assets.find((asset) => asset.id === row.assetId);
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => match && onOpenAsset(match)}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left hover:opacity-80"
                  >
                    <div>
                      <p className="font-sans text-sm text-slate-800 dark:text-slate-100">{row.description}</p>
                      <p className="mt-0.5 font-sans text-xs text-slate-500">
                        {row.asset?.assetCode ?? "Asset"} · {formatAssetDateTime(row.createdAt)}
                      </p>
                    </div>
                    {match && <AssetStatusBadge status={match.status} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
