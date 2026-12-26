"use client";

import {
  Armchair,
  ChevronRight,
  Hash,
  Laptop,
  Package,
} from "lucide-react";
import { useMemo, useState } from "react";
import { resolveAssetTypeIcon } from "@/components/erp/assets/asset-type-icon";
import { AssetConditionBadge } from "@/components/erp/assets/AssetStatusBadge";
import { MyAssetDrawer } from "@/components/erp/assets/MyAssetDrawer";
import { StatusPill } from "@/components/erp/StatusPill";
import { useAssets } from "@/hooks/use-assets";
import {
  assetHighlightSpecs,
  currentAssignee,
  formatAssetDate,
  type Asset,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

type Filter = "ALL" | "IT" | "NON_IT";

export function StaffAssignedAssets({
  userId,
  enabled = true,
}: {
  userId: string;
  enabled?: boolean;
}) {
  const assetsQuery = useAssets(
    { userId },
    { enabled: Boolean(userId) && enabled },
  );
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const assets = useMemo(() => assetsQuery.data ?? [], [assetsQuery.data]);
  const selected = useMemo(
    () => (selectedId ? assets.find((a) => a.id === selectedId) ?? null : null),
    [assets, selectedId],
  );
  const itAssets = useMemo(
    () => assets.filter((a) => a.category === "IT"),
    [assets],
  );
  const nonItAssets = useMemo(
    () => assets.filter((a) => a.category === "NON_IT"),
    [assets],
  );

  const visibleIt = filter === "NON_IT" ? [] : itAssets;
  const visibleNonIt = filter === "IT" ? [] : nonItAssets;

  return (
    <>
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary">
              <Package className="size-3.5" />
            </span>
            <h3 className="font-sans text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-200">
              Assigned assets
            </h3>
            {!assetsQuery.isLoading && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                {assets.length}
              </span>
            )}
          </div>

          {assets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted p-0.5">
              {(
                [
                  { id: "ALL", label: `All (${assets.length})` },
                  { id: "IT", label: `IT (${itAssets.length})` },
                  { id: "NON_IT", label: `Non-IT (${nonItAssets.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "rounded-md px-2 py-1 font-sans text-[11px] font-medium transition-colors cursor-pointer",
                    filter === tab.id
                      ? "bg-card text-slate-900 shadow-xs dark:text-slate-100"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {assetsQuery.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : assetsQuery.isError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-center font-sans text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            Could not load assigned assets.
          </p>
        ) : assets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200/80 px-4 py-6 text-center dark:border-border">
            <p className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
              No assets currently assigned
            </p>
            <p className="mt-0.5 font-sans text-[11px] text-slate-400">
              IT and Non-IT items issued to this employee will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleIt.length > 0 && (
              <AssetGroup
                title="IT Assets"
                icon={Laptop}
                tone="text-blue-600 dark:text-blue-400"
                assets={visibleIt}
                onSelect={(asset) => setSelectedId(asset.id)}
              />
            )}
            {visibleNonIt.length > 0 && (
              <AssetGroup
                title="Non-IT Assets"
                icon={Armchair}
                tone="text-amber-600 dark:text-amber-400"
                assets={visibleNonIt}
                onSelect={(asset) => setSelectedId(asset.id)}
              />
            )}
          </div>
        )}
      </section>

      <MyAssetDrawer
        asset={selected}
        onClose={() => setSelectedId(null)}
        stacked
      />
    </>
  );
}

function AssetGroup({
  title,
  icon: GroupIcon,
  tone,
  assets,
  onSelect,
}: {
  title: string;
  icon: typeof Laptop;
  tone: string;
  assets: Asset[];
  onSelect: (asset: Asset) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
          <GroupIcon className={cn("size-3.5", tone)} />
          {title}
        </span>
        <span className="font-sans text-[11px] tabular-nums text-slate-400">
          {assets.length} item{assets.length === 1 ? "" : "s"}
        </span>
      </div>
      <ul className="space-y-2">
        {assets.map((asset) => {
          const TypeIcon = resolveAssetTypeIcon(asset.type);
          const assignee = currentAssignee(asset);
          const specs = assetHighlightSpecs(asset.specifications, 3);
          const hasSerial =
            Boolean(asset.serialNumber?.trim()) &&
            asset.serialNumber.trim().toUpperCase() !== "N/A";
          const brandModel = [asset.brand, asset.model]
            .map((v) => v?.trim())
            .filter((v) => v && v.toLowerCase() !== "unknown")
            .join(" · ");

          return (
            <li key={asset.id}>
              <button
                type="button"
                onClick={() => onSelect(asset)}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-left transition-all hover:border-steel/40 hover:bg-white hover:shadow-xs cursor-pointer dark:border-border dark:bg-muted/30 dark:hover:bg-card"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary">
                    <TypeIcon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {asset.assetCode}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        {asset.type}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-sans text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {asset.name}
                    </p>
                    {brandModel && (
                      <p className="truncate font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        {brandModel}
                      </p>
                    )}
                    {(hasSerial || specs.length > 0) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {hasSerial && (
                          <span className="inline-flex max-w-full items-center gap-0.5 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 ring-1 ring-slate-200/80 dark:bg-card dark:text-slate-300 dark:ring-border">
                            <Hash className="size-2.5 shrink-0 text-slate-400" />
                            <span className="truncate">{asset.serialNumber}</span>
                          </span>
                        )}
                        {specs.map((chip) => (
                          <span
                            key={chip}
                            className="max-w-full truncate rounded bg-[#071b3c]/5 px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-700 dark:bg-primary/10 dark:text-slate-200"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <AssetConditionBadge condition={asset.condition} />
                      {assignee?.isTemporary && (
                        <StatusPill status="Temporary" />
                      )}
                      {assignee?.assignedAt && (
                        <span className="font-sans text-[10px] text-slate-400">
                          Issued {formatAssetDate(assignee.assignedAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
