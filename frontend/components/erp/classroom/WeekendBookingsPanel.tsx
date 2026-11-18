"use client";

import { useState } from "react";
import { CalendarDays, DoorOpen, FileDown, FileSpreadsheet, Users } from "lucide-react";
import { toast } from "sonner";
import { useWeekendClassroomBookings } from "@/hooks/use-classroom";
import { useSettings } from "@/hooks/use-settings";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  formatBookingDate,
  formatRoomLabel,
  type ClassroomBooking,
} from "@/lib/classroom";
import {
  downloadWeekendClassroomExcel,
  downloadWeekendClassroomPdf,
} from "@/lib/weekend-classroom-report";
import { cn } from "@/lib/utils";

export function WeekendBookingsPanel({
  actorUserId,
  actorRole,
  onSelect,
}: {
  actorUserId: string;
  actorRole: DashboardView;
  onSelect?: (booking: ClassroomBooking) => void;
}) {
  const query = useWeekendClassroomBookings(actorUserId, actorRole, true);
  const settingsQuery = useSettings();
  const [busy, setBusy] = useState<"pdf" | "xlsx" | null>(null);
  const saturday = query.data?.saturday;
  const sunday = query.data?.sunday;
  const byDate = query.data?.byDate ?? {};
  const canDownload = Boolean(query.data) && !query.isLoading;

  const runDownload = async (format: "pdf" | "xlsx") => {
    if (!query.data) {
      toast.error("Weekend bookings are still loading");
      return;
    }
    setBusy(format);
    try {
      if (format === "pdf") {
        await downloadWeekendClassroomPdf({
          data: query.data,
          logoUrl: settingsQuery.data?.campusLogoUrl,
        });
        toast.success("PDF downloaded");
      } else {
        await downloadWeekendClassroomExcel({ data: query.data });
        toast.success("Excel downloaded");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not download report",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Weekend Classroom Bookings
          </h2>
          <p className="text-xs text-slate-500">
            Confirmed Saturday & Sunday bookings for the current weekend
            {saturday && sunday
              ? ` (${formatBookingDate(saturday)} – ${formatBookingDate(sunday)})`
              : ""}
            . A summary notification is sent to DI and Admin every Friday at 2:30 PM
            Asia/Colombo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void runDownload("pdf")}
            disabled={!canDownload || busy !== null}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200/80 bg-card px-3 text-sm font-medium text-slate-700 transition-transform hover:bg-muted hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:border-border dark:text-slate-200"
          >
            <FileDown className="size-4" />
            {busy === "pdf" ? "Preparing…" : "Download PDF"}
          </button>
          <button
            type="button"
            onClick={() => void runDownload("xlsx")}
            disabled={!canDownload || busy !== null}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200/80 bg-card px-3 text-sm font-medium text-slate-700 transition-transform hover:bg-muted hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 dark:border-border dark:text-slate-200"
          >
            <FileSpreadsheet className="size-4" />
            {busy === "xlsx" ? "Preparing…" : "Download Excel"}
          </button>
        </div>
      </div>

      {query.isLoading && (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      )}
      {query.isError && (
        <p className="text-sm text-rose-600">Could not load weekend bookings.</p>
      )}

      {!query.isLoading && saturday && sunday && (
        <div className="grid gap-4 lg:grid-cols-2">
          {[saturday, sunday].map((day) => {
            const rows = byDate[day] ?? [];
            return (
              <section
                key={day}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90"
              >
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                    <CalendarDays className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatBookingDate(day)}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {rows.length} booking{rows.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>

                {rows.length === 0 ? (
                  <p className="rounded-xl border border-dashed p-6 text-center text-xs text-slate-500">
                    No bookings
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {rows.map((b) => (
                      <li key={b.id}>
                        <button
                          type="button"
                          onClick={() => onSelect?.(b)}
                          className={cn(
                            "w-full rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 text-left transition-all hover:shadow-sm dark:border-border dark:bg-muted/30",
                            onSelect && "cursor-pointer",
                          )}
                        >
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {b.startTime} – {b.endTime}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <DoorOpen className="size-3.5 text-[#224c94]" />
                            {b.rooms.map((r) => formatRoomLabel(r.room)).join(", ")}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                            <Users className="size-3.5" />
                            {b.department.name} · {b.booker.fullName}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
