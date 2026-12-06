"use client";

import { CalendarDays, Clock3 } from "lucide-react";
import { useMemo, useState } from "react";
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
import { getSriLankaHolidays, holidayLabelForDate } from "@/lib/sri-lanka-holidays";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const PREVIEW_LIMIT = 3;
const PREVIEW_LIMIT_WITH_HOLIDAY = 2;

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
      if (userFilter && booking.userId !== userFilter) return false;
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
  now = Date.now(),
  onRetry,
  onOpenDay,
  onOpenBooking,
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
   */
  leadHoursList: Array<number | null | undefined>;
  /** Clock used for lead-time / past checks (ms). */
  now?: number;
  onRetry?: () => void;
  /** Switch to Day view for this date so the user can book a slot. */
  onOpenDay: (date: string) => void;
  onOpenBooking: (booking: BookingRecord) => void;
}) {
  const today = colomboDateKey();
  const nowDate = useMemo(() => new Date(now), [now]);
  const cells = useMemo(() => buildMonthGrid(monthDate), [monthDate]);
  const byDay = useMemo(() => {
    const map = new Map<string, BookingRecord[]>();
    for (const cell of cells) {
      if (!cell.inMonth) continue;
      map.set(cell.date, bookingsForDay(bookings, cell.date, userFilter));
    }
    return map;
  }, [bookings, cells, userFilter]);

  const [popupDate, setPopupDate] = useState<string | null>(null);
  const popupRows = popupDate ? (byDay.get(popupDate) ?? []) : [];
  const popupHolidayLabel = popupDate ? holidayLabelForDate(popupDate) : null;
  const popupBookable = popupDate ? dayIsBookable(popupDate, leadHoursList, nowDate) : false;

  if (loading) {
    return (
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: 35 }).map((_, index) => (
          <div
            key={index}
            className="min-h-[4.5rem] animate-pulse rounded-xl bg-muted sm:min-h-[6.5rem]"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-10 text-center dark:border-rose-900 dark:bg-rose-950/30">
        <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
          Could not load this month’s bookings.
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
            const holidays = cell.inMonth ? getSriLankaHolidays(cell.date) : [];
            const holidayLabel = holidays.length > 0 ? holidays.map((h) => h.name).join(" · ") : null;
            const isToday = cell.date === today;
            const isHoliday = Boolean(holidayLabel);
            const bookable = cell.inMonth ? dayIsBookable(cell.date, leadHoursList, nowDate) : false;
            const inactive = cell.inMonth && !bookable;
            const hasBookings = rows.length > 0;
            /** Open day sheet to view bookings and/or book; empty unavailable days stay inert. */
            const canOpenDaySheet = cell.inMonth && (bookable || hasBookings);
            const previewCap = isHoliday || inactive ? PREVIEW_LIMIT_WITH_HOLIDAY : PREVIEW_LIMIT;
            const preview = rows.slice(0, previewCap);
            const extra = Math.max(0, rows.length - preview.length);

            return (
              <div
                key={cell.date}
                role={canOpenDaySheet ? "button" : undefined}
                tabIndex={canOpenDaySheet ? 0 : undefined}
                aria-disabled={inactive && !hasBookings ? true : undefined}
                title={
                  inactive
                    ? hasBookings
                      ? isHoliday
                        ? `${holidayLabel} · View only — not available to book`
                        : "View only — not available to book"
                      : isHoliday
                        ? `${holidayLabel} · Not available to book`
                        : "Not available to book (past or lead time)"
                    : holidayLabel ?? undefined
                }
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
                  "flex min-h-[4.75rem] min-w-0 flex-col gap-1 border-r border-b border-slate-100 p-1.5 text-left transition-colors sm:min-h-[7rem] sm:gap-1.5 sm:p-2 dark:border-slate-800",
                  !cell.inMonth && "cursor-default bg-slate-50/40 dark:bg-slate-950/30",
                  cell.inMonth &&
                    bookable &&
                    !isHoliday &&
                    "cursor-pointer hover:bg-slate-50/90 focus-visible:bg-slate-50 dark:hover:bg-slate-800/50 dark:focus-visible:bg-slate-800/50",
                  cell.inMonth &&
                    bookable &&
                    isHoliday &&
                    "cursor-pointer bg-amber-50/70 hover:bg-amber-50 focus-visible:bg-amber-50 dark:bg-amber-950/25 dark:hover:bg-amber-950/40 dark:focus-visible:bg-amber-950/40",
                  inactive &&
                    hasBookings &&
                    !isHoliday &&
                    "cursor-pointer bg-slate-100/90 opacity-80 hover:bg-slate-100 focus-visible:bg-slate-100 dark:bg-slate-950/55 dark:opacity-75 dark:hover:bg-slate-900/70 dark:focus-visible:bg-slate-900/70",
                  inactive &&
                    hasBookings &&
                    isHoliday &&
                    "cursor-pointer bg-amber-50/50 opacity-85 hover:bg-amber-50/80 focus-visible:bg-amber-50/80 dark:bg-amber-950/20 dark:opacity-75 dark:hover:bg-amber-950/35 dark:focus-visible:bg-amber-950/35",
                  inactive &&
                    !hasBookings &&
                    !isHoliday &&
                    "cursor-not-allowed bg-slate-100/90 opacity-70 dark:bg-slate-950/55 dark:opacity-60",
                  inactive &&
                    !hasBookings &&
                    isHoliday &&
                    "cursor-not-allowed bg-amber-50/50 opacity-75 dark:bg-amber-950/20 dark:opacity-65",
                  "[&:nth-child(7n)]:border-r-0",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full font-sans text-[11px] font-semibold sm:size-7 sm:text-xs",
                    !cell.inMonth && "text-slate-300 dark:text-slate-600",
                    cell.inMonth && !isToday && bookable && !isHoliday && "text-slate-700 dark:text-slate-200",
                    cell.inMonth && !isToday && bookable && isHoliday && "text-amber-800 dark:text-amber-200",
                    inactive && !isToday && !isHoliday && "text-slate-400 dark:text-slate-500",
                    inactive && !isToday && isHoliday && "text-amber-700/80 dark:text-amber-300/70",
                    isToday && bookable && "bg-navy text-gold dark:bg-gold dark:text-navy",
                    isToday && inactive && "bg-slate-400 text-white dark:bg-slate-600 dark:text-slate-200",
                  )}
                >
                  {Number(cell.date.slice(-2))}
                </span>

                {cell.inMonth && (
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                    {holidayLabel && (
                      <span
                        className={cn(
                          "block truncate rounded-md border px-1 py-0.5 font-sans text-[9px] leading-tight font-medium sm:text-[10px]",
                          inactive
                            ? "border-amber-200/70 bg-amber-100/60 text-amber-800/80 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200/70"
                            : "border-amber-200/90 bg-amber-100/90 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-100",
                        )}
                        title={holidayLabel}
                      >
                        {holidayLabel}
                      </span>
                    )}
                    {inactive && !holidayLabel && (
                      <span className="block truncate rounded-md border border-slate-200/80 bg-slate-200/70 px-1 py-0.5 font-sans text-[9px] leading-tight font-medium text-slate-500 sm:text-[10px] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                        Unavailable
                      </span>
                    )}
                    {preview.map((booking) => {
                      const window = bookingWindowOnDate(booking, cell.date);
                      if (!window) return null;
                      return (
                        <button
                          key={booking.id}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenBooking(booking);
                          }}
                          className={cn(
                            "block w-full truncate rounded-md px-1 py-0.5 text-left font-sans text-[9px] leading-tight transition-colors sm:text-[10px]",
                            booking.userId
                              ? "bg-blue-50 text-blue-800 hover:bg-blue-100/90 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950/80"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700",
                            inactive && "opacity-95",
                          )}
                          title={`${formatMinutes(window.startMin)} · ${bookingLabel(booking)} — view details`}
                        >
                          <span className="font-medium">{formatMinutes(window.startMin)}</span>
                          <span className="hidden sm:inline"> · {bookingLabel(booking)}</span>
                        </button>
                      );
                    })}
                    {extra > 0 && (
                      <span className="px-1 font-sans text-[9px] font-medium text-slate-500 sm:text-[10px] dark:text-slate-400">
                        +{extra} more
                      </span>
                    )}
                    {rows.length === 0 && !holidayLabel && !inactive && (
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
                {popupDate ? formatDateHeading(popupDate) : "Day bookings"}
              </DialogTitle>
              <DialogDescription className="font-sans text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                {popupBookable
                  ? "Confirmed bookings only. Open Day view to book a free slot."
                  : "Confirmed bookings only. This day is not available for new bookings."}
              </DialogDescription>
            </DialogHeader>
            {!popupBookable && (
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
            {popupHolidayLabel && (
              <div
                className="mt-3 rounded-xl border border-amber-200/90 bg-amber-50 px-3 py-2 dark:border-amber-800/80 dark:bg-amber-950/40"
                role="status"
              >
                <p className="font-sans text-[10px] font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">
                  Public holiday
                </p>
                <p className="mt-0.5 font-sans text-sm font-medium text-amber-950 dark:text-amber-100">
                  {popupHolidayLabel}
                </p>
              </div>
            )}
          </div>

          <div className="custom-scrollbar max-h-[min(22rem,50dvh)] space-y-2 overflow-y-auto px-4 py-4 sm:px-6">
            {popupRows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-700">
                <CalendarDays className="size-7 text-slate-400 dark:text-slate-500" />
                <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  No confirmed bookings
                </p>
                <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                  {popupBookable
                    ? "This day is clear — open Day view to reserve a slot."
                    : "No confirmed bookings on this day."}
                </p>
              </div>
            ) : (
              popupRows.map((booking) => {
                const window = popupDate ? bookingWindowOnDate(booking, popupDate) : null;
                return (
                  <button
                    key={booking.id}
                    type="button"
                    onClick={() => onOpenBooking(booking)}
                    className="flex w-full min-w-0 items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 text-left transition-colors hover:bg-slate-100/90 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:bg-slate-800/60"
                  >
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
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
                        {" · "}
                        {booking.user.fullName}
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
            {popupBookable && (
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
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
