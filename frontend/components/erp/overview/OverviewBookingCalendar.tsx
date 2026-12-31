"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BookingDetailDialog } from "@/components/erp/bookings/BookingDetailView";
import { OverviewCalendarEvents } from "@/components/erp/overview/OverviewCalendarEvents";
import {
  BookingMonthCalendar,
  type CalendarLeaveItem,
} from "@/components/erp/bookings/BookingMonthCalendar";
import { WorkspaceCalendarEventDialog } from "@/components/erp/workspace/WorkspaceCalendarEventDialog";
import { useMyAnnualLeavePlan } from "@/hooks/use-annual-leave-submission";
import { useMyBookings } from "@/hooks/use-bookings";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useMyLeaveRequests } from "@/hooks/use-leave";
import { useManagedHolidays } from "@/hooks/use-managed-holidays";
import { useWorkspaceCalendarEvents } from "@/hooks/use-workspace";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";
import type { WorkspaceCalendarEvent } from "@/lib/workspace";
import { isHolidayVisibleForStaff } from "@/lib/managed-holidays";
import {
  addDateKey,
  addMonthsKey,
  colomboDateKey,
  formatMonthHeading,
  monthEndKey,
  monthStartKey,
  type BookingRecord,
} from "@/lib/bookings";
import type { UserDetail } from "@/lib/users";

/**
 * Personal month calendar for Employee / HOD / COO Overview.
 * Shows only the logged-in user’s bookings, public/company holidays, and
 * regular off days from their working shift — not the campus-wide schedule.
 *
 * TODO(google-calendar): When Google Calendar OAuth is connected, merge the
 * employee’s synced Google Calendar events into the day cells (distinct color
 * + legend entry). Do not replace bookings/holidays/off-days; layer them on.
 */
export function OverviewBookingCalendar() {
  const router = useRouter();
  const { view } = useDashboardView();
  const showWorkspace = canAccessEmployeeSelfService(view);
  const { user, detail } = useDashboardActor();
  const userId = user?.id ?? null;
  const [monthDate, setMonthDate] = useState(() => colomboDateKey());
  const [focus, setFocus] = useState<BookingRecord | null>(null);
  const [focusWorkspaceEvent, setFocusWorkspaceEvent] =
    useState<WorkspaceCalendarEvent | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const monthFrom = monthStartKey(monthDate);
  const monthTo = monthEndKey(monthDate);
  const holidayFrom = addDateKey(monthFrom, -7);
  const holidayTo = addDateKey(monthTo, 7);
  const visibleYear = Number(monthDate.slice(0, 4));

  const mineQuery = useMyBookings(userId);
  const leavesQuery = useMyLeaveRequests(showWorkspace ? userId : null, visibleYear);
  const annualPlanQuery = useMyAnnualLeavePlan(showWorkspace ? userId : null, visibleYear);
  const managedHolidaysQuery = useManagedHolidays({ from: holidayFrom, to: holidayTo });
  const workspaceCalendarQuery = useWorkspaceCalendarEvents(
    showWorkspace ? userId : null,
    monthFrom,
    monthTo,
  );
  const workspaceEvents = showWorkspace
    ? (workspaceCalendarQuery.data?.events ?? [])
    : [];
  const workspaceConnected =
    showWorkspace && Boolean(workspaceCalendarQuery.data?.connected);

  const assignedShift =
    detail?.shift ??
    (user && "shift" in user ? (user as UserDetail).shift : null);
  /** Prefer work_schedules non-working days; fall back to shift.offDays (Sat/Sun). */
  const offDays = useMemo(() => {
    const schedules = detail?.workSchedules;
    if (schedules?.length) {
      return schedules.filter((row) => !row.isWorking).map((row) => row.dayOfWeek);
    }
    return assignedShift?.offDays ?? [6, 7];
  }, [assignedShift?.offDays, detail?.workSchedules]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  /** Own confirmed bookings that overlap the visible month (no campus-wide feed). */
  const bookings = useMemo(() => {
    const monthStartMs = new Date(`${monthFrom}T00:00:00+05:30`).getTime();
    const monthEndMs =
      new Date(`${monthTo}T00:00:00+05:30`).getTime() + 24 * 60 * 60 * 1000;
    const rows = (mineQuery.data ?? []).filter((booking) => {
      if (booking.status !== "CONFIRMED") return false;
      if (userId) {
        const onTheirCalendar =
          booking.userId === userId ||
          (booking.bookedFor ?? []).some((entry) => entry.user.id === userId);
        if (!onTheirCalendar) return false;
      }
      const start = new Date(booking.startDateTime).getTime();
      const end = new Date(booking.endDateTime).getTime();
      return end > monthStartMs && start < monthEndMs;
    });
    return rows.sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
  }, [mineQuery.data, monthFrom, monthTo, userId]);

  /** All visible HR-managed campus holidays (statutory, public, company, event). */
  const companyHolidays = useMemo(
    () =>
      (managedHolidaysQuery.data ?? []).filter((holiday) =>
        isHolidayVisibleForStaff(holiday, user),
      ),
    [managedHolidaysQuery.data, user],
  );

  /** Active employee leave applications + HR-approved annual leave plan dates overlapping this month. */
  const monthLeaves = useMemo<CalendarLeaveItem[]>(() => {
    const applied: CalendarLeaveItem[] = (leavesQuery.data ?? [])
      .filter((leave) => {
        if (leave.status === "REJECTED" || leave.status === "CANCELLED") {
          return false;
        }
        const startKey = leave.startDate.slice(0, 10);
        const endKey = leave.endDate.slice(0, 10);
        return endKey >= monthFrom && startKey <= monthTo;
      })
      .map((leave) => ({
        id: leave.id,
        type: leave.type,
        status: leave.status,
        startDate: leave.startDate,
        endDate: leave.endDate,
        isHalfDay: leave.isHalfDay,
        halfDayPeriod: leave.halfDayPeriod ?? null,
        shortLeaveDuration: leave.shortLeaveDuration ?? null,
        startTime: leave.startTime ?? null,
        endTime: leave.endTime ?? null,
        reason: leave.reason,
      }));

    // Merge submitted (PENDING) and HR-approved (APPROVED) annual leave plan dates
    // so both submitted plans and HR-approved plans (including 1-time quarter changes)
    // immediately appear on the employee's Overview calendar.
    const plan = annualPlanQuery.data;
    const sub = plan?.submission;
    if (
      plan &&
      sub &&
      (sub.status === "APPROVED" || sub.status === "PENDING") &&
      sub.dates.length > 0
    ) {
      const coveredAnnualDates = new Set<string>();
      for (const req of applied) {
        if (req.type !== "ANNUAL") continue;
        const start = new Date(`${req.startDate.slice(0, 10)}T00:00:00Z`);
        const end = new Date(`${req.endDate.slice(0, 10)}T00:00:00Z`);
        while (start <= end) {
          coveredAnnualDates.add(start.toISOString().slice(0, 10));
          start.setUTCDate(start.getUTCDate() + 1);
        }
      }

      const quarterLabelByDate = new Map<string, string>();
      for (const q of plan.quarters ?? []) {
        for (const d of q.dates) {
          quarterLabelByDate.set(d, q.label);
        }
      }

      const pendingChangeOldSet = new Set(
        sub.pendingChange?.status === "PENDING"
          ? sub.pendingChange.oldDates
          : [],
      );

      for (const dateKey of sub.dates) {
        if (dateKey < monthFrom || dateKey > monthTo) continue;
        if (coveredAnnualDates.has(dateKey)) continue;
        const qLabel = quarterLabelByDate.get(dateKey);
        const beingReplaced = pendingChangeOldSet.has(dateKey);
        applied.push({
          id: `annual-plan-${plan.targetYear}-${dateKey}`,
          type: "ANNUAL",
          status: sub.status === "APPROVED" ? "APPROVED" : "PENDING_HR",
          startDate: dateKey,
          endDate: dateKey,
          isHalfDay: false,
          halfDayPeriod: null,
          shortLeaveDuration: null,
          startTime: null,
          endTime: null,
          reason:
            sub.status === "APPROVED"
              ? beingReplaced
                ? `Approved annual leave (${qLabel ?? plan.targetYear}) — change request pending HR`
                : qLabel
                  ? `HR-approved annual leave plan (${qLabel})`
                  : `HR-approved ${plan.targetYear} annual leave plan`
              : `Submitted ${plan.targetYear} annual leave plan (Pending HR approval)`,
        });
      }

      // If a 1-time quarter change is pending HR review, also indicate the newly requested dates
      if (sub.pendingChange?.status === "PENDING") {
        const existingPlanSet = new Set(sub.dates);
        for (const dateKey of sub.pendingChange.newDates) {
          if (dateKey < monthFrom || dateKey > monthTo) continue;
          if (coveredAnnualDates.has(dateKey) || existingPlanSet.has(dateKey)) continue;
          applied.push({
            id: `annual-change-pending-${plan.targetYear}-${dateKey}`,
            type: "ANNUAL",
            status: "PENDING_HR",
            startDate: dateKey,
            endDate: dateKey,
            isHalfDay: false,
            halfDayPeriod: null,
            shortLeaveDuration: null,
            startTime: null,
            endTime: null,
            reason: `Requested Quarter ${sub.pendingChange.quarterIndex} change (Pending HR approval)`,
          });
        }
      }
    }

    return applied;
  }, [annualPlanQuery.data, leavesQuery.data, monthFrom, monthTo]);

  const loading = Boolean(userId) && mineQuery.isLoading;
  const error =
    mineQuery.isError || leavesQuery.isError || annualPlanQuery.isError;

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
              My calendar · Asia/Colombo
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
        <div className="flex items-center gap-3">
          {showWorkspace && (
            <Link
              href="/workspace"
              className="text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-400"
            >
              My Workspace
            </Link>
          )}
          {showWorkspace && (
            <Link
              href="/leaves"
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              My Leaves
            </Link>
          )}
          <Link
            href="/bookings"
            className="text-xs font-medium text-steel hover:underline dark:text-primary"
          >
            Open Bookings
          </Link>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-sans text-[10px] text-slate-600 sm:text-[11px] dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-blue-500" aria-hidden />
          My bookings
        </span>
        {workspaceConnected && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-indigo-600" aria-hidden />
              Google Classroom
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-green-600" aria-hidden />
              Google Meet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-cyan-600" aria-hidden />
              Google Calendar
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-emerald-500" aria-hidden />
          Approved leave
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-sm border border-dashed border-sky-500 bg-sky-100 dark:bg-sky-950"
            aria-hidden
          />
          Pending leave
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-amber-500" aria-hidden />
          Public holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-violet-500" aria-hidden />
          Company holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-slate-400" aria-hidden />
          Off day
        </span>
      </div>

      <div className="glass rounded-2xl p-3 sm:p-4">
        <BookingMonthCalendar
          personal
          compact
          monthDate={monthDate}
          bookings={bookings}
          loading={loading}
          error={error}
          userFilter={userId ?? ""}
          leadHoursList={[]}
          managedHolidays={companyHolidays}
          leaves={monthLeaves}
          workspaceEvents={workspaceEvents}
          offDays={offDays}
          now={nowMs}
          onRetry={() => {
            void mineQuery.refetch();
            void leavesQuery.refetch();
            void annualPlanQuery.refetch();
            void workspaceCalendarQuery.refetch();
          }}
          onOpenDay={(day) => {
            if (!day) return;
            router.push(`/bookings?date=${encodeURIComponent(day)}`);
          }}
          onOpenBooking={(booking) => setFocus(booking)}
          onOpenWorkspaceEvent={(event) => setFocusWorkspaceEvent(event)}
        />
      </div>

      <OverviewCalendarEvents monthDate={monthDate} now={nowMs} />

      <BookingDetailDialog
        booking={focus}
        canCancel={false}
        onClose={() => setFocus(null)}
        onCancel={() => setFocus(null)}
      />

      <WorkspaceCalendarEventDialog
        event={focusWorkspaceEvent}
        onClose={() => setFocusWorkspaceEvent(null)}
      />
    </section>
  );
}
