"use client";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useSubmitGuard } from "@/components/erp/WriteButton";
import { useAssetTypes } from "@/hooks/use-assets";
import { useFacilities, useSaveFacilityLink } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import type { FacilitySummary } from "@/lib/bookings";
import type { DashboardView } from "@/lib/dashboard-view";

const NOT_LINKED = "";

export function FacilityAssetLinksSettings({ actorView }: { actorView: DashboardView }) {
  const facilitiesQuery = useFacilities();
  const itTypes = useAssetTypes("IT");
  const nonItTypes = useAssetTypes("NON_IT");
  const saveLink = useSaveFacilityLink();
  const guard = useSubmitGuard(saveLink.isPending);

  const typeNames = (category: FacilitySummary["category"], current: string | null) => {
    const source = category === "IT" ? itTypes.data?.types : nonItTypes.data?.types;
    const names = (source ?? []).filter((type) => type.isActive && type.name !== "Other").map((type) => type.name);
    if (current && !names.includes(current)) names.push(current);
    return names;
  };

  const change = (facility: FacilitySummary, value: string) => {
    void guard.run(async () => {
      try {
        await saveLink.mutateAsync({
          id: facility.id,
          payload: { actorRole: actorView, assetType: value === NOT_LINKED ? null : value },
        });
        toast.success(
          value === NOT_LINKED ? `${facility.name} now uses a fixed quantity` : `${facility.name} linked to ${value}`,
        );
      } catch (caught) {
        const message = caught instanceof ApiError || caught instanceof Error ? caught.message : "Could not save the link";
        toast.error(message);
      }
    });
  };

  const facilities = facilitiesQuery.data ?? [];

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/75">
      <h2 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Facility asset links
        {guard.pending ? <Loader2 className="size-3.5 animate-spin text-slate-500" aria-hidden /> : null}
      </h2>
      <p className="mt-1 max-w-2xl font-sans text-xs text-slate-500 dark:text-slate-400">
        A linked facility can be booked up to the number of assets of that type whose status is Available, minus
        bookings that overlap the same time. Booking never changes an asset&apos;s status. An unlinked facility uses its
        fixed quantity. DI only.
      </p>

      {facilitiesQuery.isLoading && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading facilities…</p>}
      {facilitiesQuery.isError && (
        <p className="mt-4 text-sm text-rose-700 dark:text-rose-300">
          Could not load facilities.{" "}
          <button type="button" onClick={() => void facilitiesQuery.refetch()} className="cursor-pointer font-medium underline">
            Retry
          </button>
        </p>
      )}
      {!facilitiesQuery.isLoading && !facilitiesQuery.isError && facilities.length === 0 && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No facilities are set up yet.</p>
      )}

      {facilities.length > 0 && (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {facilities.map((facility) => (
            <li
              key={facility.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{facility.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {facility.availableQuantity} {facility.assetType ? "available assets" : "fixed quantity"} ·{" "}
                  {facility.category === "IT" ? "IT" : "Non-IT"}
                </p>
              </div>
              <select
                aria-label={`${facility.name} asset type`}
                value={facility.assetType ?? NOT_LINKED}
                disabled={guard.pending}
                onChange={(event) => change(facility, event.target.value)}
                className="h-9 min-w-44 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value={NOT_LINKED}>Not linked (fixed quantity)</option>
                {typeNames(facility.category, facility.assetType).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
