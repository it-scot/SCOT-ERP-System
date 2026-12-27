"use client";

import { CalendarCheck2, CalendarDays, Clock3, GraduationCap, Video } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  colomboDateKeyFromIso,
  formatWorkspaceTime,
  type WorkspaceCalendarEvent,
} from "@/lib/workspace";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  bookingWindowOnDate,
  buildMonthGrid,
  colomboDateKey,
  dayIsBookable,
  formatDateHeading,
  formatMinutes,
  type BookingRecord,
} from "@/lib/bookings";
import { formatStaffCardName } from "@/lib/users";
import {
  managedHolidaysOnDate,
  type ManagedHoliday,
} from "@/lib/managed-holidays";
import { dateKeyToScheduleDay } from "@/lib/shifts";
import { getSriLankaHolidays, holidayLabelForDate } from "@/lib/sri-lanka-holidays";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const PREVIEW_LIMIT = 3;
const PREVIEW_LIMIT_WITH_HOLIDAY = 2;
const COMPACT_PREVIEW_LIMIT = 2;
const COMPACT_PREVIEW_LIMIT_WITH_HOLIDAY = 1;

export type CalendarLeaveItem = {
  id: string;
  type: string;
  status: string;
  startDate: string;
  endDate: string;
  isHalfDay?: boolean;
  halfDayPeriod?: "MORNING" | "AFTERNOON" | null;
  shortLeaveDuration?: "MIN_30" | "HOUR_1" | "HOUR_1_5" | null;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
};

const CALENDAR_LEAVE_TYPE_LABELS: Record<string, string> = {
  ANNUAL: "Annual Leave",
  CASUAL: "Casual Leave",
  MATERNITY: "Maternity Leave",
  PATERNITY: "Paternity Leave",
  BEREAVEMENT: "Bereavement Leave",
  NO_PAY: "No-Pay Leave",
  COMP_OFF: "Comp-Off",
  SHORT_LEAVE: "Short Leave",
  HALF_DAY: "Half-Day Leave",
};

function calendarLeaveTypeLabel(type: string) {
  return CALENDAR_LEAVE_TYPE_LABELS[type] ?? type.replace(/_/g, " ");
}

function calendarLeaveStatusLabel(status: string) {
  if (status === "APPROVED") return "Approved";
  if (status === "PENDING_SUPERVISOR") return "Pending Supervisor";
  if (status === "PENDING_HOD") return "Pending HOD";
  if (status === "PENDING_HR") return "Pending HR";
  return "Pending";
}

function calendarLeaveScopeLabel(leave: CalendarLeaveItem) {
  if (leave.startTime && leave.endTime) {
    return `${leave.startTime}–${leave.endTime}`;
  }
  if (leave.isHalfDay) {
    return leave.halfDayPeriod === "AFTERNOON"
      ? "Half Day (PM)"
      : leave.halfDayPeriod === "MORNING"
        ? "Half Day (AM)"
        : "Half Day";
  }
  if (leave.shortLeaveDuration === "MIN_30") return "30m";
  if (leave.shortLeaveDuration === "HOUR_1") return "1h";
  if (leave.shortLeaveDuration === "HOUR_1_5") return "1.5h";
  return "Full Day";
}

function calendarLeaveChipText(leave: CalendarLeaveItem) {
  const type = calendarLeaveTypeLabel(leave.type);
  const scope =
    leave.startTime && leave.endTime
      ? `${leave.startTime}–${leave.endTime}`
      : leave.isHalfDay
        ? leave.halfDayPeriod === "AFTERNOON"
          ? "PM"
          : leave.halfDayPeriod === "MORNING"
            ? "AM"
            : "Half Day"
        : leave.shortLeaveDuration === "MIN_30"
          ? "30m"
          : leave.shortLeaveDuration === "HOUR_1"
            ? "1h"
            : leave.shortLeaveDuration === "HOUR_1_5"
              ? "1.5h"
              : null;
  const pendingSuffix = leave.status === "APPROVED" ? "" : " (Pending)";
  return scope ? `${type} · ${scope}${pendingSuffix}` : `${type}${pendingSuffix}`;
}

function bookingLabel(booking: BookingRecord) {
  if (booking.type === "CLASSROOM") {
    return booking.classroom?.name ?? "Classroom";
  }
  return booking.facilityType?.name ?? "Facility";
}

function bookingsForDay(bookings: BookingRecord[], date: string, userFilter: string) {
  return bookings
    .filter((booking) => {
      if (booking.status !== "CONFIRMED") return false;
      if (userFilter) {
        const matchesUser =
          booking.userId === userFilter ||
          (booking.bookedFor ?? []).some((entry) => entry.user.id === userFilter);
        if (!matchesUser) return false;
      }
      return Boolean(bookingWindowOnDate(booking, date));
    })
    .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
}

export function BookingMonthCalendar({
  monthDate,
  bookings,
  loading,
  error,
  userFilter = "",
  leadHoursList,
  managedHolidays = [],
  /** Employee leave applications (approved & pending) to show on the calendar. */
  leaves = [],
  /** Synced Google Workspace events (Classroom, Meet, Calendar) for personal Overview. */
  workspaceEvents = [],
  /** Weekly off days from the employee’s shift/work schedule (1=Mon…7=Sun). */
  offDays = [],
  now = Date.now(),
  /** Smaller cells for Overview embeds; Bookings page keeps the default density. */
  compact = false,
  /**
   * Personal Overview calendar: own bookings + leaves + holidays + off days only.
   * Skips campus lead-time “unavailable” styling and booking CTAs.
   */
  personal = false,
  onRetry,
  onOpenDay,
  onOpenBooking,
  onOpenWorkspaceEvent,
}: {
  /** Any day inside the month being shown (YYYY-MM-DD). */
  monthDate: string;
  bookings: BookingRecord[];
  loading?: boolean;
  error?: boolean;
  userFilter?: string;
  /**
   * Lead times used by Day view for this section (classroom setting, or each facility).
   * A day is disabled when none of these still have an open 08:00–18:00 slot.
   * Ignored when `personal` is true.
   */
  leadHoursList: Array<number | null | undefined>;
  /** HR-managed holidays overlapping this month (company / campus). */
  managedHolidays?: ManagedHoliday[];
  /** Active leave requests (approved / pending) for personal calendar display. */
  leaves?: CalendarLeaveItem[];
  /** Synced Google Classroom, Google Meet, and Google Calendar events. */
  workspaceEvents?: WorkspaceCalendarEvent[];
  offDays?: number[];
  /** Clock used for lead-time / past checks (ms). */
  now?: number;
  compact?: boolean;
  personal?: boolean;
  onRetry?: () => void;
  /** Switch to Day view for this date so the user can book a slot. */
  onOpenDay: (date: string) => void;
  onOpenBooking: (booking: BookingRecord) => void;
  onOpenWorkspaceEvent?: (event: WorkspaceCalendarEvent) => void;
}) {
  const today = colomboDateKey();
  const nowDate = useMemo(() => new Date(now), [now]);
  const offDaySet = useMemo(() => new Set(offDays), [offDays]);
  const cells = useMemo(() => buildMonthGrid(monthDate), [monthDate]);
  const byDay = useMemo(() => {
    const map = new Map<string, BookingRecord[]>();
    for (const cell of cells) {
      if (!cell.inMonth) continue;
      map.set(cell.date, bookingsForDay(bookings, cell.date, userFilter));
    }
    return map;
  }, [bookings, cells, userFilter]);

  const leavesByDay = useMemo(() => {
    const map = new Map<string, CalendarLeaveItem[]>();
    if (!leaves.length) return map;
    for (const cell of cells) {
      if (!cell.inMonth) continue;
      const isWeeklyOff =
        personal && offDaySet.has(dateKeyToScheduleDay(cell.date));
      const isPublic = getSriLankaHolidays(cell.date).length > 0;
      const isCampus = managedHolidaysOnDate(managedHolidays, cell.date).length > 0;
      const matches = leaves.filter((leave) => {
        if (leave.status === "REJECTED" || leave.status === "CANCELLED") return false;
        const startKey = leave.startDate.slice(0, 10);
        const endKey = leave.endDate.slice(0, 10);
        if (!(startKey <= cell.date && cell.date <= endKey)) return false;
        // For multi-day leave ranges spanning weekends/holidays, do not paint off-days or holidays as leave
        const isMultiDay = startKey !== endKey;
        if (isMultiDay && (isWeeklyOff || isPublic || isCampus)) return false;
        return true;
      });
      if (matches.length > 0) {
        matches.sort((a, b) => {
          if (a.status === "APPROVED" && b.status !== "APPROVED") return -1;
          if (b.status === "APPROVED" && a.status !== "APPROVED") return 1;
          return 0;
        });
        map.set(cell.date, matches);
      }
    }
    return map;
  }, [cells, leaves, managedHolidays, offDaySet, personal]);

  const workspaceByDay = useMemo(() => {
    const map = new Map<string, WorkspaceCalendarEvent[]>();
    if (!workspaceEvents.length) return map;
    for (const cell of cells) {
      if (!cell.inMonth) continue;
      const matches = workspaceEvents.filter((ev) => {
        const startKey = colomboDateKeyFromIso(ev.startAt);
        if (!startKey) return false;
        const startMs = new Date(ev.startAt).getTime();
        const endMs = new Date(ev.endAt).getTime();
        if (ev.sourceType === "GOOGLE_CLASSROOM") {
          const dueKey = colomboDateKeyFromIso(ev.endAt) || startKey;
          return dueKey === cell.date;
        }
        // Google Calendar all-day end dates and midnight-ending events are exclusive.
        const inclusiveEndIso =
          Number.isFinite(startMs) &&
          Number.isFinite(endMs) &&
          endMs > startMs
            ? new Date(endMs - 1).toISOString()
            : ev.endAt;
        const endKey = colomboDateKeyFromIso(inclusiveEndIso) || startKey;
        return startKey <= cell.date && cell.date <= endKey;
      });
      if (matches.length > 0) {
        matches.sort((a, b) => a.startAt.localeCompare(b.startAt));
        map.set(cell.date, matches);
      }
    }
    return map;
  }, [cells, workspaceEvents]);

  const [popupDate, setPopupDate] = useState<string | null>(null);
  const popupRows = popupDate ? (byDay.get(popupDate) ?? []) : [];
  const popupLeaves = popupDate ? (leavesByDay.get(popupDate) ?? []) : [];
  const popupWorkspaceEvents = popupDate ? (workspaceByDay.get(popupDate) ?? []) : [];
  const popupPublicLabel = popupDate ? holidayLabelForDate(popupDate) : null;
  const popupManaged = popupDate ? managedHolidaysOnDate(managedHolidays, popupDate) : [];
  const popupIsOffDay = popupDate
    ? offDaySet.has(dateKeyToScheduleDay(popupDate))
    : false;
  const popupBookingDisabled = popupManaged.some((holiday) => holiday.disableBooking);
  const popupBookable = personal
    ? false
    : popupDate
      ? dayIsBookable(popupDate, leadHoursList, nowDate, {
          bookingDisabled: popupBookingDisabled,
        })
      : false;

  if (loading) {
    return (
      <div className={cn("grid grid-cols-7", compact ? "gap-1" : "gap-1.5 sm:gap-2")}>
        {Array.from({ length: 35 }).map((_, index) => (
          <div
            key={index}
            className={cn(
              "animate-pulse rounded-xl bg-muted",
              compact
                ? "min-h-[3rem] sm:min-h-[4.25rem]"
                : "min-h-[4.5rem] sm:min-h-[6.5rem]",
            )}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-10 text-center dark:border-rose-900 dark:bg-rose-950/30">
        <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
          {personal
            ? "Could not load your personal calendar."
            : "Could not load this month’s bookings."}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="h-9 cursor-pointer rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
        <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/90 dark:border-slate-700 dark:bg-slate-950/50">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-1 py-2 text-center font-sans text-[10px] font-semibold tracking-wide text-slate-500 uppercase sm:text-[11px] dark:text-slate-400"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 bg-white dark:bg-slate-900/40">
          {cells.map((cell) => {
            const rows = cell.inMonth ? (byDay.get(cell.date) ?? []) : [];
            const dayLeaves = cell.inMonth ? (leavesByDay.get(cell.date) ?? []) : [];
            const dayWorkspace = cell.inMonth ? (workspaceByDay.get(cell.date) ?? []) : [];
            const hasApprovedLeave = dayLeaves.some((leave) => leave.status === "APPROVED");
            const hasPendingLeave = dayLeaves.some((leave) => leave.status !== "APPROVED");
            const hasLeave = dayLeaves.length > 0;
            const publicHolidays = cell.inMonth ? getSriLankaHolidays(cell.date) : [];
            const publicLabel =
              publicHolidays.length > 0 ? publicHolidays.map((h) => h.name).join(" · ") : null;
            const campusHolidays = cell.inMonth
              ? managedHolidaysOnDate(managedHolidays, cell.date)
              : [];
            const campusLabel =
              campusHolidays.length > 0 ? campusHolidays.map((h) => h.name).join(" · ") : null;
            const bookingDisabled = campusHolidays.some((holiday) => holiday.disableBooking);
            const isToday = cell.date === today;
            const isPublicHoliday = Boolean(publicLabel);
            const isCampusHoliday = Boolean(campusLabel);
            const isHoliday = isPublicHoliday || isCampusHoliday;
            const isOffDay =
              cell.inMonth && personal && offDaySet.has(dateKeyToScheduleDay(cell.date));
            const bookable = personal
              ? false
              : cell.inMonth
                ? dayIsBookable(cell.date, leadHoursList, nowDate, { bookingDisabled })
                : false;
            const inactive = !personal && cell.inMonth && !bookable;
            const hasBookings = rows.length > 0;
            /** Personal: any in-month day; Bookings: bookable or has bookings. */
            const canOpenDaySheet = personal
              ? cell.inMonth
              : cell.inMonth && (bookable || hasBookings);
            const crowded = isHoliday || inactive || isOffDay || hasLeave;
            const previewCap = compact
              ? crowded
                ? COMPACT_PREVIEW_LIMIT_WITH_HOLIDAY
                : COMPACT_PREVIEW_LIMIT
              : crowded
                ? PREVIEW_LIMIT_WITH_HOLIDAY
                : PREVIEW_LIMIT;
            const preview = rows.slice(0, previewCap);
            const remainingSlots = Math.max(0, previewCap - preview.length);
            const wsCap =
              remainingSlots > 0
                ? remainingSlots
                : !compact && dayWorkspace.length > 0
                  ? 1
                  : 0;
            const wsPreview = dayWorkspace.slice(0, wsCap);
            const extra =
              Math.max(0, rows.length - preview.length) +
              Math.max(0, dayWorkspace.length - wsPreview.length);
            const titleBits = [
              publicLabel,
              campusLabel,
              ...dayLeaves.map((leave) => calendarLeaveChipText(leave)),
              ...dayWorkspace.map((ev) => ev.title),
              isOffDay ? "Regular off day" : null,
              !personal && inactive
                ? hasBookings
                  ? "View only — not available to book"
                  : bookingDisabled
                    ? "Not available to book (campus holiday)"
                    : "Not available to book (past or lead time)"
                : null,
            ].filter(Boolean);

            return (
              <div
                key={cell.date}
                role={canOpenDaySheet ? "button" : undefined}
                tabIndex={canOpenDaySheet ? 0 : undefined}
                aria-disabled={!personal && inactive && !hasBookings ? true : undefined}
                title={titleBits.length ? titleBits.join(" · ") : undefined}
                onClick={() => {
                  if (!canOpenDaySheet) return;
                  setPopupDate(cell.date);
                }}
                onKeyDown={(event) => {
                  if (!canOpenDaySheet) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setPopupDate(cell.date);
                  }
                }}
                className={cn(
                  "flex min-w-0 flex-col border-r border-b border-slate-100 text-left transition-colors dark:border-slate-800",
                  compact
                    ? "min-h-[3.25rem] gap-0.5 p-1 sm:min-h-[4.5rem] sm:p-1.5"
                    : "min-h-[4.75rem] gap-1 p-1.5 sm:min-h-[7rem] sm:gap-1.5 sm:p-2",
                  !cell.inMonth && "cursor-default bg-slate-50/40 dark:bg-slate-950/30",
                  // Personal / bookable working day
                  cell.inMonth &&
                    !isHoliday &&
                    !isOffDay &&
                    !hasLeave &&
                    (personal || bookable) &&
                    "cursor-pointer hover:bg-slate-50/90 focus-visible:bg-slate-50 dark:hover:bg-slate-800/50 dark:focus-visible:bg-slate-800/50",
                  // Approved leave (emerald) — personal calendar
                  cell.inMonth &&
                    !isHoliday &&
                    hasApprovedLeave &&
                    "cursor-pointer border-l-[3px] border-l-emerald-500 bg-emerald-50/90 hover:bg-emerald-100/80 focus-visible:bg-emerald-50 dark:border-l-emerald-400 dark:bg-emerald-950/45 dark:hover:bg-emerald-950/65 dark:focus-visible:bg-emerald-950/65",
                  // Pending leave (sky) — personal calendar when no approved leave on day
                  cell.inMonth &&
                    !isHoliday &&
                    !hasApprovedLeave &&
                    hasPendingLeave &&
                    "cursor-pointer border-l-[3px] border-l-sky-500 bg-sky-50/85 hover:bg-sky-100/75 focus-visible:bg-sky-50 dark:border-l-sky-400 dark:bg-sky-950/40 dark:hover:bg-sky-950/60 dark:focus-visible:bg-sky-950/60",
                  // Company holiday (purple)
                  cell.inMonth &&
                    isCampusHoliday &&
                    (personal || bookable || hasBookings) &&
                    "cursor-pointer border-l-[3px] border-l-violet-500 bg-violet-100 hover:bg-violet-200/80 focus-visible:bg-violet-100 dark:border-l-violet-400 dark:bg-violet-950/55 dark:hover:bg-violet-950/70 dark:focus-visible:bg-violet-950/70",
                  // Public holiday (amber)
                  cell.inMonth &&
                    isPublicHoliday &&
                    !isCampusHoliday &&
                    (personal || bookable || hasBookings) &&
                    "cursor-pointer border-l-[3px] border-l-amber-500 bg-amber-100 hover:bg-amber-200/80 focus-visible:bg-amber-100 dark:border-l-amber-400 dark:bg-amber-950/55 dark:hover:bg-amber-950/70 dark:focus-visible:bg-amber-950/70",
                  // Regular off day (gray) — personal only; holidays & leaves win visually
                  cell.inMonth &&
                    isOffDay &&
                    !isHoliday &&
                    !hasLeave &&
                    "cursor-pointer border-l-[3px] border-l-slate-400 bg-slate-200/80 hover:bg-slate-200 focus-visible:bg-slate-200 dark:border-l-slate-500 dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800",
                  // Bookings-page lead-time inactive (non-personal)
                  inactive &&
                    hasBookings &&
                    !isHoliday &&
                    "cursor-pointer bg-slate-100/90 opacity-80 hover:bg-slate-100 focus-visible:bg-slate-100 dark:bg-slate-950/55 dark:opacity-75 dark:hover:bg-slate-900/70 dark:focus-visible:bg-slate-900/70",
                  inactive &&
                    hasBookings &&
                    isCampusHoliday &&
                    "cursor-pointer border-l-[3px] border-l-violet-400 bg-violet-100/90 hover:bg-violet-100 focus-visible:bg-violet-100 dark:border-l-violet-500 dark:bg-violet-950/45 dark:hover:bg-violet-950/60 dark:focus-visible:bg-violet-950/60",
                  inactive &&
                    hasBookings &&
                    isPublicHoliday &&
                    !isCampusHoliday &&
                    "cursor-pointer border-l-[3px] border-l-amber-400 bg-amber-100/90 hover:bg-amber-100 focus-visible:bg-amber-100 dark:border-l-amber-500 dark:bg-amber-950/45 dark:hover:bg-amber-950/60 dark:focus-visible:bg-amber-950/60",
                  inactive &&
                    !hasBookings &&
                    !isHoliday &&
                    "cursor-not-allowed bg-slate-100/90 opacity-70 dark:bg-slate-950/55 dark:opacity-60",
                  inactive &&
                    !hasBookings &&
                    isCampusHoliday &&
                    "cursor-not-allowed border-l-[3px] border-l-violet-400 bg-violet-100/80 dark:border-l-violet-500 dark:bg-violet-950/40",
                  inactive &&
                    !hasBookings &&
                    isPublicHoliday &&
                    !isCampusHoliday &&
                    "cursor-not-allowed border-l-[3px] border-l-amber-400 bg-amber-100/80 dark:border-l-amber-500 dark:bg-amber-950/40",
                  "[&:nth-child(7n)]:border-r-0",
                )}
              >
                <span
                  className={cn(
                    "inline-flex items-center justify-center rounded-full font-sans font-semibold",
                    compact
                      ? "size-5 text-[10px] sm:size-6 sm:text-[11px]"
                      : "size-6 text-[11px] sm:size-7 sm:text-xs",
                    !cell.inMonth && "text-slate-300 dark:text-slate-600",
                    cell.inMonth &&
                      !isToday &&
                      !isHoliday &&
                      !isOffDay &&
                      (personal || bookable) &&
                      "text-slate-700 dark:text-slate-200",
                    cell.inMonth &&
                      !isToday &&
                      isCampusHoliday &&
                      "bg-violet-600/15 font-bold text-violet-900 dark:bg-violet-400/20 dark:text-violet-100",
                    cell.inMonth &&
                      !isToday &&
                      isPublicHoliday &&
                      !isCampusHoliday &&
                      "bg-amber-600/15 font-bold text-amber-950 dark:bg-amber-400/20 dark:text-amber-100",
                    cell.inMonth &&
                      !isToday &&
                      isOffDay &&
                      !isHoliday &&
                      "bg-slate-400/20 font-bold text-slate-600 dark:bg-slate-500/25 dark:text-slate-300",
                    inactive && !isToday && !isHoliday && "text-slate-400 dark:text-slate-500",
                    isToday &&
                      (personal || bookable) &&
                      "bg-navy text-gold dark:bg-gold dark:text-navy",
                    isToday &&
                      !personal &&
                      inactive &&
                      "bg-slate-400 text-white dark:bg-slate-600 dark:text-slate-200",
                  )}
                >
                  {Number(cell.date.slice(-2))}
                </span>

                {cell.inMonth && (
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                    {publicLabel && (
                      <span
                        className="block truncate rounded-md border border-amber-400/80 bg-amber-200 px-1 py-0.5 font-sans text-[9px] leading-tight font-semibold text-amber-950 sm:text-[10px] dark:border-amber-500/70 dark:bg-amber-500/25 dark:text-amber-50"
                        title={publicLabel}
                      >
                        {publicLabel}
                      </span>
                    )}
                    {campusLabel && (
                      <span
                        className="block truncate rounded-md border border-violet-400/80 bg-violet-200 px-1 py-0.5 font-sans text-[9px] leading-tight font-semibold text-violet-950 sm:text-[10px] dark:border-violet-500/70 dark:bg-violet-500/25 dark:text-violet-50"
                        title={campusLabel}
                      >
                        {campusLabel}
                      </span>
                    )}
                    {dayLeaves.slice(0, compact ? 1 : 2).map((leave) => {
                      const approved = leave.status === "APPROVED";
                      const label = calendarLeaveChipText(leave);
                      return (
                        <span
                          key={leave.id}
                          className={cn(
                            "block truncate rounded-md border px-1 py-0.5 font-sans text-[9px] leading-tight font-semibold sm:text-[10px]",
                            approved
                              ? "border-emerald-400/80 bg-emerald-200/85 text-emerald-950 dark:border-emerald-600/80 dark:bg-emerald-500/25 dark:text-emerald-50"
                              : "border-dashed border-sky-400 bg-sky-100 text-sky-950 dark:border-sky-500/80 dark:bg-sky-500/20 dark:text-sky-100",
                          )}
                          title={`${label} — ${calendarLeaveStatusLabel(leave.status)}`}
                        >
                          {label}
                        </span>
                      );
                    })}
                    {dayLeaves.length > (compact ? 1 : 2) && (
                      <span
                        className={cn(
                          "block truncate px-1 font-sans text-[9px] font-medium sm:text-[10px]",
                          hasApprovedLeave
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-sky-700 dark:text-sky-300",
                        )}
                      >
                        +{dayLeaves.length - (compact ? 1 : 2)} leave
                      </span>
                    )}
                    {isOffDay && !publicLabel && !campusLabel && !hasLeave && (
                      <span className="block truncate rounded-md border border-slate-300/80 bg-slate-300/70 px-1 py-0.5 font-sans text-[9px] leading-tight font-medium text-slate-600 sm:text-[10px] dark:border-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
                        Off day
                      </span>
                    )}
                    {!personal && inactive && !publicLabel && !campusLabel && (
                      <span className="block truncate rounded-md border border-slate-200/80 bg-slate-200/70 px-1 py-0.5 font-sans text-[9px] leading-tight font-medium text-slate-500 sm:text-[10px] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                        Unavailable
                      </span>
                    )}
                    {preview.map((booking) => {
                      const window = bookingWindowOnDate(booking, cell.date);
                      if (!window) return null;
                      const mine = personal || Boolean(booking.userId);
                      return (
                        <button
                          key={booking.id}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenBooking(booking);
                          }}
                          className={cn(
                            "block w-full truncate rounded-md border px-1 py-0.5 text-left font-sans text-[9px] leading-tight font-medium transition-colors sm:text-[10px]",
                            mine
                              ? "border-blue-200/80 bg-blue-50 text-blue-900 hover:bg-blue-100 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-100 dark:hover:bg-blue-950"
                              : "border-slate-200/80 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800",
                          )}
                          title={`${formatMinutes(window.startMin)} · ${bookingLabel(booking)} — view details`}
                        >
                          <span className="font-semibold">{formatMinutes(window.startMin)}</span>
                          <span className="hidden sm:inline"> · {bookingLabel(booking)}</span>
                        </button>
                      );
                    })}
                    {wsPreview.map((ev) => {
                      const isClassroom = ev.sourceType === "GOOGLE_CLASSROOM";
                      const isMeet = ev.sourceType === "GOOGLE_MEET";
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenWorkspaceEvent?.(ev);
                          }}
                          className={cn(
                            "block w-full truncate rounded-md border px-1 py-0.5 text-left font-sans text-[9px] leading-tight font-semibold transition-colors sm:text-[10px]",
                            isClassroom
                              ? "border-indigo-300/90 bg-indigo-100/90 text-indigo-950 hover:bg-indigo-200/80 dark:border-indigo-700 dark:bg-indigo-950/75 dark:text-indigo-100 dark:hover:bg-indigo-950"
                              : isMeet
                                ? "border-green-300/90 bg-green-100/90 text-green-950 hover:bg-green-200/80 dark:border-green-700 dark:bg-green-950/75 dark:text-green-100 dark:hover:bg-green-950"
                                : "border-cyan-300/90 bg-cyan-100/90 text-cyan-950 hover:bg-cyan-200/80 dark:border-cyan-700 dark:bg-cyan-950/75 dark:text-cyan-100 dark:hover:bg-cyan-950",
                          )}
                          title={ev.title}
                        >
                          {!ev.allDay && (
                            <span className="hidden font-bold sm:inline">
                              {formatWorkspaceTime(isClassroom ? ev.endAt : ev.startAt)} ·{" "}
                            </span>
                          )}
                          {ev.title}
                        </button>
                      );
                    })}
                    {extra > 0 && (
                      <span className="block truncate px-1 font-sans text-[9px] font-medium text-slate-500 sm:text-[10px] dark:text-slate-400">
                        +{extra} more
                      </span>
                    )}
                    {rows.length === 0 &&
                      !publicLabel &&
                      !campusLabel &&
                      !isOffDay &&
                      !inactive &&
                      !compact && (
                      <span className="hidden px-1 font-sans text-[10px] text-slate-300 sm:block dark:text-slate-600">
                        Free
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={Boolean(popupDate)} onOpenChange={(open) => !open && setPopupDate(null)}>
        <DialogContent
          className="z-[110] gap-0 overflow-hidden p-0 sm:max-w-md dark:border-slate-700 dark:bg-slate-900"
          onPointerDownOutside={(event) => {
            // Keep this sheet open while the booking details dialog is stacked above it.
            if (document.querySelector("[data-booking-detail-dialog]")) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (document.querySelector("[data-booking-detail-dialog]")) {
              event.preventDefault();
            }
          }}
          onFocusOutside={(event) => {
            if (document.querySelector("[data-booking-detail-dialog]")) {
              event.preventDefault();
            }
          }}
        >
          <div className="shrink-0 border-b border-slate-200/80 px-4 pb-3 pt-1 pr-12 sm:px-6 sm:py-4 dark:border-slate-700">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="font-sans text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
                {popupDate ? formatDateHeading(popupDate) : personal ? "Your day" : "Day bookings"}
              </DialogTitle>
              <DialogDescription className="font-sans text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                {personal
                  ? "Your leaves, bookings, holidays, and off days for this date."
                  : popupBookable
                    ? "Confirmed bookings only. Open Day view to book a free slot."
                    : "Confirmed bookings only. This day is not available for new bookings."}
              </DialogDescription>
            </DialogHeader>
            {!personal && !popupBookable && (
              <div
                className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950/50"
                role="status"
              >
                <p className="font-sans text-[10px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Unavailable to book
                </p>
                <p className="mt-0.5 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  You can view existing bookings, but new reservations are closed for this day.
                </p>
              </div>
            )}
            {popupPublicLabel && (
              <div
                className="mt-3 rounded-xl border border-amber-400/80 bg-amber-100 px-3 py-2 dark:border-amber-500/60 dark:bg-amber-500/20"
                role="status"
              >
                <p className="font-sans text-[10px] font-bold tracking-wide text-amber-800 uppercase dark:text-amber-200">
                  Public holiday
                </p>
                <p className="mt-0.5 font-sans text-sm font-semibold text-amber-950 dark:text-amber-50">
                  {popupPublicLabel}
                </p>
              </div>
            )}
            {popupManaged.length > 0 && (
              <div
                className="mt-3 rounded-xl border border-violet-400/80 bg-violet-100 px-3 py-2 dark:border-violet-500/60 dark:bg-violet-500/20"
                role="status"
              >
                <p className="font-sans text-[10px] font-bold tracking-wide text-violet-800 uppercase dark:text-violet-200">
                  {personal ? "Company holiday" : "Campus holiday"}
                </p>
                <p className="mt-0.5 font-sans text-sm font-semibold text-violet-950 dark:text-violet-50">
                  {popupManaged.map((holiday) => holiday.name).join(" · ")}
                </p>
              </div>
            )}
            {personal && popupIsOffDay && (
              <div
                className="mt-3 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 dark:border-slate-600 dark:bg-slate-800/60"
                role="status"
              >
                <p className="font-sans text-[10px] font-bold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                  Regular off day
                </p>
                <p className="mt-0.5 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  From your working shift schedule.
                </p>
              </div>
            )}
            {popupLeaves.length > 0 && (
              <div className="mt-3 space-y-2" role="status">
                {popupLeaves.map((leave) => {
                  const approved = leave.status === "APPROVED";
                  return (
                    <div
                      key={leave.id}
                      className={cn(
                        "rounded-xl border px-3 py-2",
                        approved
                          ? "border-emerald-400/80 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40"
                          : "border-dashed border-sky-400 bg-sky-50 dark:border-sky-700 dark:bg-sky-950/35",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-sans text-[10px] font-bold tracking-wide uppercase",
                            approved
                              ? "text-emerald-800 dark:text-emerald-200"
                              : "text-sky-800 dark:text-sky-200",
                          )}
                        >
                          <CalendarCheck2 className="size-3.5 shrink-0" />
                          {leave.id.startsWith("annual-plan-") ||
                          leave.id.startsWith("annual-change-pending-")
                            ? "Annual leave plan"
                            : "Leave application"}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold",
                            approved
                              ? "bg-emerald-200/80 text-emerald-900 dark:bg-emerald-800/70 dark:text-emerald-100"
                              : "bg-sky-200/80 text-sky-900 dark:bg-sky-800/70 dark:text-sky-100",
                          )}
                        >
                          {calendarLeaveStatusLabel(leave.status)}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "mt-1 font-sans text-sm font-semibold",
                          approved
                            ? "text-emerald-950 dark:text-emerald-50"
                            : "text-sky-950 dark:text-sky-50",
                        )}
                      >
                        {calendarLeaveTypeLabel(leave.type)} · {calendarLeaveScopeLabel(leave)}
                      </p>
                      {leave.reason && (
                        <p className="mt-0.5 line-clamp-2 font-sans text-xs text-slate-600 dark:text-slate-300">
                          {leave.reason}
                        </p>
                      )}
                    </div>
                  );
                })}
                {personal && (
                  <Link
                    href="/leaves"
                    onClick={() => setPopupDate(null)}
                    className="inline-flex font-sans text-xs font-medium text-steel hover:underline dark:text-primary"
                  >
                    Manage in My Leaves →
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="custom-scrollbar max-h-[min(22rem,50dvh)] space-y-2 overflow-y-auto px-4 py-4 sm:px-6">
            {popupWorkspaceEvents.length > 0 && (
              <div className="space-y-2 pb-1">
                <p className="font-sans text-[10px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Google Workspace ({popupWorkspaceEvents.length})
                </p>
                {popupWorkspaceEvents.map((ev) => {
                  const isClassroom = ev.sourceType === "GOOGLE_CLASSROOM";
                  const isMeet = ev.sourceType === "GOOGLE_MEET";
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onOpenWorkspaceEvent?.(ev)}
                      className={cn(
                        "flex w-full min-w-0 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                        isClassroom
                          ? "border-indigo-200/90 bg-indigo-50/80 hover:bg-indigo-100/80 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70"
                          : isMeet
                            ? "border-green-200/90 bg-green-50/80 hover:bg-green-100/80 dark:border-green-800/70 dark:bg-green-950/40 dark:hover:bg-green-950/70"
                            : "border-cyan-200/90 bg-cyan-50/80 hover:bg-cyan-100/80 dark:border-cyan-800/70 dark:bg-cyan-950/40 dark:hover:bg-cyan-950/70",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                          isClassroom
                            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200"
                            : isMeet
                              ? "bg-green-100 text-green-700 dark:bg-green-900/60 dark:text-green-200"
                              : "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/60 dark:text-cyan-200",
                        )}
                      >
                        {isClassroom ? (
                          <GraduationCap className="size-3.5" aria-hidden />
                        ) : isMeet ? (
                          <Video className="size-3.5" aria-hidden />
                        ) : (
                          <CalendarDays className="size-3.5" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block break-words font-sans text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                          {ev.title}
                        </span>
                        <span className="block font-sans text-xs text-slate-500 dark:text-slate-400">
                          {isClassroom
                            ? `Google Classroom · Due ${formatWorkspaceTime(ev.endAt)}`
                            : isMeet
                              ? `Google Meet · ${formatWorkspaceTime(ev.startAt)} – ${formatWorkspaceTime(ev.endAt)}`
                              : ev.allDay
                                ? "Google Calendar · All day"
                                : `Google Calendar · ${formatWorkspaceTime(ev.startAt)} – ${formatWorkspaceTime(ev.endAt)}`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {popupRows.length === 0 ? (
              popupWorkspaceEvents.length === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-700">
                <CalendarDays className="size-7 text-slate-400 dark:text-slate-500" />
                <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  {personal ? "No bookings of yours" : "No confirmed bookings"}
                </p>
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  {personal
                    ? popupLeaves.length > 0
                      ? "You have leave recorded on this date and no room/facility bookings."
                      : "Nothing scheduled for you on this day."
                    : popupBookable
                      ? "This day is clear — open Day view to reserve a slot."
                      : "No confirmed bookings on this day."}
                </p>
              </div>
              )
            ) : (
              popupRows.map((booking) => {
                const window = popupDate ? bookingWindowOnDate(booking, popupDate) : null;
                return (
                  <button
                    key={booking.id}
                    type="button"
                    onClick={() => onOpenBooking(booking)}
                    className={cn(
                      "flex w-full min-w-0 items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      personal
                        ? "border-blue-200/80 bg-blue-50/80 hover:bg-blue-100/80 dark:border-blue-800/70 dark:bg-blue-950/40 dark:hover:bg-blue-950/60"
                        : "border-slate-200/80 bg-slate-50/80 hover:bg-slate-100/90 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:bg-slate-800/60",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                        personal
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-200"
                          : "bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold",
                      )}
                    >
                      <Clock3 className="size-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block break-words font-sans text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                        {bookingLabel(booking)}
                      </span>
                      <span className="block font-sans text-xs text-slate-500 dark:text-slate-400">
                        {window
                          ? `${formatMinutes(window.startMin)} – ${formatMinutes(window.endMin)}`
                          : "—"}
                        {!personal && (
                          <>
                            {" · "}
                            {formatStaffCardName(booking.user)}
                          </>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <DialogFooter className="shrink-0">
            <button
              type="button"
              onClick={() => setPopupDate(null)}
              className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 font-sans text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Close
            </button>
            {personal ? (
              <button
                type="button"
                onClick={() => {
                  if (!popupDate) return;
                  const day = popupDate;
                  setPopupDate(null);
                  onOpenDay(day);
                }}
                className="btn-primary h-11 w-full cursor-pointer rounded-xl px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg"
              >
                Make Booking
              </button>
            ) : (
              popupBookable && (
                <button
                  type="button"
                  onClick={() => {
                    if (!popupDate) return;
                    const day = popupDate;
                    setPopupDate(null);
                    onOpenDay(day);
                  }}
                  className="btn-primary h-11 w-full cursor-pointer rounded-xl px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg"
                >
                  Open Day view to book
                </button>
              )
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
