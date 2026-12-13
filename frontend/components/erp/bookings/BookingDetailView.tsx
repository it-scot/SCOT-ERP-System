"use client";

import {
  Building2,
  CalendarClock,
  DoorOpen,
  FileText,
  Layers,
  MonitorPlay,
  StickyNote,
  Users,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BookingStatusPill } from "@/components/erp/bookings/BookingStatusPill";
import {
  bookingDisplayStatus,
  bookingReasonText,
  colomboDateKey,
  extraSeatsNote,
  formatDateHeading,
  formatMinutes,
  formatWhen,
  projectorReasonText,
  type BookingRecord,
} from "@/lib/bookings";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

export function bookingDetailTitle(booking: BookingRecord) {
  if (booking.type === "CLASSROOM" && booking.classroom) {
    return `${booking.classroom.name} · ${booking.classroom.location}`;
  }
  return booking.facilityType?.name ?? "Facility";
}

function dateLabel(booking: BookingRecord) {
  const startKey = colomboDateKey(new Date(booking.startDateTime));
  const endKey = colomboDateKey(new Date(booking.endDateTime));
  if (startKey === endKey) return formatDateHeading(startKey);
  return `${formatDateHeading(startKey)} → ${formatDateHeading(endKey)}`;
}

function timeLabel(booking: BookingRecord) {
  return `${formatWhen(booking.startDateTime)} – ${formatWhen(booking.endDateTime)}`;
}

function linkedFacilityLabels(booking: BookingRecord) {
  return (booking.linkedFacilities ?? [])
    .filter((facility) => facility.status === "CONFIRMED" && facility.facilityType)
    .map((facility) =>
      facility.quantity > 1
        ? `${facility.facilityType?.name} ×${facility.quantity}`
        : (facility.facilityType?.name ?? ""),
    )
    .filter(Boolean);
}

function DetailRow({
  icon: Icon,
  label,
  value,
  wide,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950/50",
        wide && "sm:col-span-2",
      )}
    >
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 font-sans text-sm font-medium break-words text-slate-800 dark:text-slate-100">
          {value}
        </p>
      </div>
    </div>
  );
}

/** Sticky header block: type label, title, status (Close X comes from DialogContent). */
export function BookingDetailHeader({ booking }: { booking: BookingRecord }) {
  const isClassroom = booking.type === "CLASSROOM";
  const status = bookingDisplayStatus(booking);
  const TitleIcon = isClassroom ? DoorOpen : Wrench;

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy text-gold dark:bg-slate-100 dark:text-navy">
          <TitleIcon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-sans text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">
            {isClassroom ? "Classroom booking" : "Facility booking"}
          </p>
          <h3 className="mt-0.5 font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {bookingDetailTitle(booking)}
          </h3>
        </div>
      </div>
      <BookingStatusPill status={status} />
    </div>
  );
}

/** Scrollable fields + optional add-facilities / cancel actions (no header). */
export function BookingDetailContent({
  booking,
  canCancel = false,
  onCancel,
  canAddFacilities = false,
  onAddFacilities,
  /** When embedded in a drawer that already shows title/status. */
  embedded = false,
}: {
  booking: BookingRecord;
  canCancel?: boolean;
  onCancel?: () => void;
  /** Own upcoming classroom bookings can open the link-facilities flow. */
  canAddFacilities?: boolean;
  onAddFacilities?: () => void;
  embedded?: boolean;
}) {
  const isClassroom = booking.type === "CLASSROOM";
  const status = bookingDisplayStatus(booking);
  const people =
    (booking.bookedFor ?? []).map((entry) => formatStaffCardName(entry.user)).join(", ") || "—";
  const reason = bookingReasonText(booking) || "—";
  const projectorReason = projectorReasonText(booking);
  const seats =
    booking.seatCount != null
      ? String(booking.seatCount)
      : booking.type === "FACILITY"
        ? `${booking.quantity} unit${booking.quantity === 1 ? "" : "s"}`
        : "—";
  const extra = extraSeatsNote(booking.seatCount, booking.classroom?.seats);
  const facilities = linkedFacilityLabels(booking);

  return (
    <div className="space-y-4">
      {!embedded && <BookingDetailHeader booking={booking} />}

      {extra && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {extra}
        </p>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        <DetailRow icon={CalendarClock} label="Date" value={dateLabel(booking)} />
        <DetailRow icon={CalendarClock} label="Time" value={timeLabel(booking)} />
        <DetailRow icon={UserRound} label="Booked by" value={formatStaffCardName(booking.user)} />
        <DetailRow icon={Layers} label="Department" value={booking.department?.name ?? "—"} />
        <DetailRow icon={Users} label="Booked for" value={people} wide />
        <DetailRow
          icon={isClassroom ? Users : Wrench}
          label={isClassroom ? "Seats" : "Quantity"}
          value={seats}
        />
        <DetailRow icon={FileText} label="Reason" value={reason} wide />
        {projectorReason && (
          <DetailRow icon={MonitorPlay} label="Projector" value={projectorReason} wide />
        )}
        <DetailRow
          icon={StickyNote}
          label="Note"
          value={booking.specialNote?.trim() || "—"}
          wide
        />
        {isClassroom && (
          <DetailRow
            icon={Building2}
            label="Linked facilities"
            value={facilities.length ? facilities.join(", ") : "None"}
            wide
          />
        )}
      </div>

      {status === "Cancelled" && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 dark:border-rose-900 dark:bg-rose-950/40">
          <p className="font-sans text-[11px] font-medium tracking-wide text-rose-700 uppercase dark:text-rose-300">
            Cancellation
          </p>
          <p className="mt-1 font-sans text-sm text-rose-800 dark:text-rose-200">
            {booking.cancelledReason || "No reason was recorded."}
          </p>
        </div>
      )}

      {(canAddFacilities && onAddFacilities) || (canCancel && onCancel) ? (
        <div className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-slate-700">
          {canAddFacilities && onAddFacilities && (
            <button
              type="button"
              onClick={onAddFacilities}
              className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            >
              Add facilities
            </button>
          )}
          {canCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-9 w-full cursor-pointer rounded-lg bg-rose-700 px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto"
            >
              Cancel booking
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Timeline / schedule booking detail dialog — sticky header, scrolling body. */
export function BookingDetailDialog({
  booking,
  canCancel,
  onClose,
  onCancel,
  canAddFacilities = false,
  onAddFacilities,
}: {
  booking: BookingRecord | null;
  canCancel: boolean;
  onClose: () => void;
  onCancel: (booking: BookingRecord) => void;
  canAddFacilities?: boolean;
  onAddFacilities?: (booking: BookingRecord) => void;
}) {
  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-booking-detail-dialog=""
        overlayClassName="z-[115]"
        className="z-[120] flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg dark:border-slate-700 dark:bg-slate-900"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{booking ? bookingDetailTitle(booking) : "Booking"}</DialogTitle>
          <DialogDescription>Booking details</DialogDescription>
        </DialogHeader>
        {booking && (
          <>
            <div className="shrink-0 border-b border-slate-200/80 bg-background px-6 py-4 dark:border-slate-700 dark:bg-slate-900">
              <BookingDetailHeader booking={booking} />
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <BookingDetailContent
                booking={booking}
                embedded
                canCancel={canCancel}
                onCancel={() => onCancel(booking)}
                canAddFacilities={canAddFacilities}
                onAddFacilities={
                  onAddFacilities ? () => onAddFacilities(booking) : undefined
                }
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function formatBookingClockRange(startMin: number, endMin: number) {
  return `${formatMinutes(startMin)}–${formatMinutes(endMin)}`;
}
