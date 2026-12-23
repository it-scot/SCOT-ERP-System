"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateSettings } from "@/hooks/use-settings";
import type { DashboardView } from "@/lib/dashboard-view";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const MIN_INTERVAL = 1;
const MAX_INTERVAL = 180;

export function OtConfirmationSettings({
  actorView,
  otConfirmationMinutes,
  loading,
  loadError,
}: {
  actorView: DashboardView;
  otConfirmationMinutes: number;
  loading: boolean;
  loadError: boolean;
}) {
  const updateSettings = useUpdateSettings();
  const [minutes, setMinutes] = useState(
    String(otConfirmationMinutes ?? DEFAULT_SETTINGS.otConfirmationMinutes),
  );

  useEffect(() => {
    setMinutes(String(otConfirmationMinutes ?? DEFAULT_SETTINGS.otConfirmationMinutes));
  }, [otConfirmationMinutes]);

  const save = async () => {
    const trimmed = minutes.trim();
    if (!/^\d+$/.test(trimmed)) {
      toast.error("OT confirmation interval must be a whole number of minutes");
      return;
    }
    const value = Number(trimmed);
    if (value < MIN_INTERVAL || value > MAX_INTERVAL) {
      toast.error(`Interval must be between ${MIN_INTERVAL} and ${MAX_INTERVAL} minutes`);
      return;
    }

    try {
      await updateSettings.mutateAsync({
        otConfirmationMinutes: value,
        actorRole: actorView,
      });
    } catch {
      // Toast comes from the mutation onError.
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Overtime punch confirmation
          </h2>
          <p className="mt-1 max-w-xl font-sans text-xs text-slate-500 dark:text-slate-400">
            When a punch is recorded after shift end, wait this many minutes before confirming out
            and stopping OT. If another punch arrives within the interval, the employee is treated
            as still working and OT continues. HR only.
          </p>
        </div>
        <WriteButton
          type="button"
          pending={updateSettings.isPending}
          disabled={loading || loadError}
          onClick={() => void save()}
          className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
        >
          {updateSettings.isPending ? "Saving…" : "Save interval"}
        </WriteButton>
      </div>

      {loadError ? (
        <p className="font-sans text-xs text-rose-600 dark:text-rose-400">
          Could not load OT confirmation settings.
        </p>
      ) : (
        <div className="max-w-xs space-y-1.5">
          <Label
            htmlFor="ot-confirmation-minutes"
            className="font-sans text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Confirmation interval (minutes)
          </Label>
          <Input
            id="ot-confirmation-minutes"
            type="number"
            min={MIN_INTERVAL}
            max={MAX_INTERVAL}
            step={1}
            disabled={loading}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
          <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Default: {DEFAULT_SETTINGS.otConfirmationMinutes} minutes (allowed: {MIN_INTERVAL}–
            {MAX_INTERVAL} min).
          </p>
        </div>
      )}
    </section>
  );
}
