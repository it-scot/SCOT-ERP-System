"use client";

import { CalendarCheck2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSyncSriLankaHolidays } from "@/hooks/use-managed-holidays";
import { ApiError } from "@/lib/api";

const AVAILABLE_YEARS = [2025, 2026, 2027] as const;

export function SriLankaHolidaySyncSettings({
  actorView,
  showManageLink = true,
}: {
  actorView: "HR" | "DI";
  showManageLink?: boolean;
}) {
  const actor = useDashboardActor();
  const currentYear = new Date().getFullYear();
  const defaultYear = AVAILABLE_YEARS.includes(currentYear as 2025 | 2026 | 2027)
    ? currentYear
    : 2026;
  const [year, setYear] = useState<number>(defaultYear);
  const syncMutation = useSyncSriLankaHolidays();

  const handleSync = async () => {
    const actorUserId = actor.user?.id;
    if (!actorUserId) {
      toast.error("Active admin identity is still loading");
      return;
    }
    try {
      const res = await syncMutation.mutateAsync({
        actorRole: actorView,
        actorUserId,
        year,
      });
      toast.success(
        `Synced ${res.year} Sri Lanka holidays: ${res.added} added, ${res.skipped} already existed`,
      );
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Could not sync Sri Lanka holidays";
      toast.error(message);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/75">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="size-4 text-[#224c94] dark:text-[#f4b700]" />
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Sri Lanka Public Holidays
            </h2>
          </div>
          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
            Import official Sri Lanka Poya and public holidays for a selected year into campus holidays. Existing dates are skipped automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label
              htmlFor="sl-holiday-sync-year"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Year
            </label>
            <select
              id="sl-holiday-sync-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#224c94] focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            >
              {AVAILABLE_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <WriteButton
            type="button"
            pending={syncMutation.isPending}
            onClick={handleSync}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs sm:text-sm font-medium shadow-sm"
          >
            <RefreshCw className="size-3.5" />
            Sync Sri Lanka Holidays
          </WriteButton>

          {showManageLink && (
            <Link
              href="/holidays"
              className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Open Holidays
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
