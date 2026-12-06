"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BookingDetailDialog } from "@/components/erp/bookings/BookingDetailView";
import { BookingMonthCalendar } from "@/components/erp/bookings/BookingMonthCalendar";
import { useFacilities, useRangeBookings } from "@/hooks/use-bookings";
import { useManagedHolidays } from "@/hooks/use-managed-holidays";
import { useSettings } from "@/hooks/use-settings";
import {
  addDateKey,
  addMonthsKey,
  colomboDateKey,
  formatMonthHeading,
  monthEndKey,
  monthStartKey,
  type BookingRecord,
} from "@/lib/bookings";

/**
 * Compact month calendar for Employee / HOD / COO Overview.
 * Reuses BookingMonthCalendar; booking actions open the Bookings page.
 */
export function OverviewBookingCalendar() {
  const router = useRouter();
  const [monthDate, setMonthDate] = useState(() => colomboDateKey());
  const [focus, setFocus] = useState<BookingRecord | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const monthFrom = monthStartKey(monthDate);
  const monthTo = monthEndKey(monthDate);
  const holidayFrom = addDateKey(monthFrom, -7);
  const holidayTo = addDateKey(monthTo, 7);

  const settingsQuery = useSettings();
  const facilitiesQuery = useFacilities();
  const classroomMonth = useRangeBookings(monthFrom, monthTo, "CLASSROOM");
  const facilityMonth = useRangeBookings(monthFrom, monthTo, "FACILITY");
  const managedHolidaysQuery = useManagedHolidays({ from: holidayFrom, to: holidayTo });

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const bookings = useMemo(() => {
    const rows = [...(classroomMonth.data ?? []), ...(facilityMonth.data ?? [])];
    return rows.sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
  }, [classroomMonth.data, facilityMonth.data]);

  const classroomLeadHours = settingsQuery.data?.classroomLeadTimeHours ?? 0;
  const classroomLead = settingsQuery.isSuccess ? classroomLeadHours : null;
  const leadHoursList = useMemo(() => {
    const facilityLeads = (facilitiesQuery.data ?? [])
      .filter((facility) => facility.isActive)
      .map((facility) => facility.leadTimeHours);
    return [classroomLead, ...facilityLeads];
  }, [classroomLead, facilitiesQuery.data]);

  const loading =
    classroomMonth.isLoading ||
    facilityMonth.isLoading ||
    (settingsQuery.isLoading && !settingsQuery.isSuccess);
  const error = classroomMonth.isError || facilityMonth.isError;

  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonthDate((current) => addMonthsKey(current, -1))}
            className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-600 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="size-4" />
          </button>
          <div className="min-w-0">
            <p className="truncate font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {formatMonthHeading(monthDate)}
            </p>
            <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Bookings calendar · Asia/Colombo
            </p>
          </div>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonthDate((current) => addMonthsKey(current, 1))}
            className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-600 dark:hover:bg-slate-800"
          >
            <ChevronRight className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonthDate(colomboDateKey())}
            className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600"
          >
            Today
          </button>
        </div>
        <Link
          href="/bookings"
          className="text-xs font-medium text-steel hover:underline dark:text-primary"
        >
          Open Bookings
        </Link>
      </div>

      <div className="glass rounded-2xl p-3 sm:p-4">
        <BookingMonthCalendar
          compact
          monthDate={monthDate}
          bookings={bookings}
          loading={loading}
          error={error}
          leadHoursList={leadHoursList}
          managedHolidays={managedHolidaysQuery.data ?? []}
          now={nowMs}
          onRetry={() => {
            void classroomMonth.refetch();
            void facilityMonth.refetch();
          }}
          onOpenDay={() => {
            router.push("/bookings");
          }}
          onOpenBooking={(booking) => setFocus(booking)}
        />
      </div>

      <BookingDetailDialog
        booking={focus}
        canCancel={false}
        onClose={() => setFocus(null)}
        onCancel={() => setFocus(null)}
      />
    </section>
  );
}
