"use client";

import { motion } from "framer-motion";
import {
  CalendarClock,
  CalendarOff,
  DoorOpen,
  Repeat,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WriteButton } from "@/components/erp/WriteButton";
import { BookingStatusPill } from "@/components/erp/bookings/BookingStatusPill";
import { useCancelBooking } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  bookingDisplayStatus,
  bookingReasonText,
  extraSeatsNote,
  formatWhen,
  type BookingRecord,
} from "@/lib/bookings";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";

function bookingTitle(booking: BookingRecord) {
  if (booking.type === "CLASSROOM" && booking.classroom) {
    return `${booking.classroom.name} · ${booking.classroom.location}`;
  }
  return booking.facilityType?.name ?? "Facility";
}

function MetaLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="min-w-0 font-sans text-[11px] leading-snug text-slate-600 dark:text-slate-300">
      <span className="font-medium text-slate-500 dark:text-slate-400">{label}: </span>
      <span className="break-words [overflow-wrap:anywhere]">{value}</span>
    </p>
  );
}

/** Reason, department, who it is for, seats, linked facilities, and the note for one booking. */
export function BookingDetailLines({ booking }: { booking: BookingRecord }) {
  const facilities = (booking.linkedFacilities ?? [])
    .filter((facility) => facility.status === "CONFIRMED" && facility.facilityType)
    .map((facility) =>
      facility.quantity > 1
        ? `${facility.facilityType?.name} ×${facility.quantity}`
        : facility.facilityType?.name,
    )
    .join(", ");
  const reason = bookingReasonText(booking);
  const people = (booking.bookedFor ?? []).map((entry) => entry.user.fullName).join(", ");
  const extra = extraSeatsNote(booking.seatCount, booking.classroom?.seats);
  const seats =
    booking.seatCount != null
      ? String(booking.seatCount)
      : booking.type === "FACILITY" && booking.quantity > 1
        ? String(booking.quantity)
        : null;

  return (
    <div className="mt-2 min-w-0 space-y-1">
      {reason && <MetaLine label="Reason" value={reason} />}
      {booking.department && <MetaLine label="Department" value={booking.department.name} />}
      {people && <MetaLine label="Booked for" value={people} />}
      {seats && (
        <MetaLine
          label={booking.type === "CLASSROOM" ? "Seats" : "Quantity"}
          value={seats}
        />
      )}
      {facilities && <MetaLine label="Facilities" value={facilities} />}
      {extra && (
        <p className="min-w-0 break-words font-sans text-[11px] text-amber-800 [overflow-wrap:anywhere] dark:text-amber-200">
          {extra}
        </p>
      )}
      {booking.specialNote?.trim() && (
        <MetaLine label="Note" value={booking.specialNote.trim()} />
      )}
    </div>
  );
}

function BookingsEmptyState({
  variant,
  message,
}: {
  variant: "upcoming" | "past";
  message: string;
}) {
  const Icon = variant === "upcoming" ? CalendarClock : CalendarOff;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-slate-50/70 px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-950/40"
    >
      <div className="relative mb-3 grid size-24 place-items-center">
        <motion.div
          aria-hidden
          className="absolute inset-2 rounded-full bg-gold/25 blur-xl dark:bg-gold/15"
          animate={{ opacity: [0.4, 0.85, 0.4], scale: [0.92, 1.08, 0.92] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="relative grid size-14 place-items-center rounded-2xl border border-slate-200/80 bg-white text-steel shadow-sm dark:border-slate-600 dark:bg-slate-900 dark:text-gold"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
        >
          <Icon className="size-7" aria-hidden />
        </motion.span>
        <motion.span
          aria-hidden
          className="absolute top-2 right-3 size-2 rounded-full bg-gold"
          animate={{ opacity: [0.2, 1, 0.2], y: [0, -6, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
        />
        <motion.span
          aria-hidden
          className="absolute bottom-3 left-2 size-1.5 rounded-full bg-steel/70 dark:bg-primary/80"
          animate={{ opacity: [0.2, 1, 0.2], y: [0, 5, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        />
      </div>
      <p className="max-w-[14rem] font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
        {message}
      </p>
      <p className="mt-1 max-w-[16rem] font-sans text-xs text-slate-500 dark:text-slate-400">
        {variant === "upcoming"
          ? "Book a classroom or facility from the Booking tab."
          : "Finished and cancelled bookings will show up here."}
      </p>
    </motion.div>
  );
}

export function MyBookings({
  bookings,
  loading,
  error,
  userId,
  actorRole,
  isAdmin,
  onRetry,
  embedded = false,
}: {
  bookings: BookingRecord[];
  loading: boolean;
  error: boolean;
  userId: string | null;
  actorRole: Role;
  isAdmin: boolean;
  onRetry: () => void;
  embedded?: boolean;
}) {
  const cancel = useCancelBooking(userId);
  const [target, setTarget] = useState<BookingRecord | null>(null);
  const [reason, setReason] = useState("");
  const now = Date.now();
  const visibleBookings = bookings.filter((booking) => !booking.linkedClassroomBookingId);
  const upcoming = visibleBookings
    .filter(
      (booking) =>
        booking.status === "CONFIRMED" && new Date(booking.endDateTime).getTime() > now,
    )
    .sort(
      (a, b) =>
        new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime(),
    );
  const past = visibleBookings
    .filter((booking) => !upcoming.some((item) => item.id === booking.id))
    .sort(
      (a, b) =>
        new Date(b.startDateTime).getTime() - new Date(a.startDateTime).getTime(),
    );

  const submitCancel = async () => {
    if (!target || !userId || reason.trim().length < 3) return;
    try {
      await cancel.mutateAsync({
        id: target.id,
        payload: {
          actorUserId: userId,
          actorRole,
          cancelledReason: reason.trim(),
        },
      });
      setTarget(null);
      setReason("");
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof Error)) {
        return;
      }
    }
  };

  return (
    <section
      className={
        embedded
          ? ""
          : "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/75"
      }
    >
      {!embedded && (
        <div className="mb-1">
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            My bookings
          </h2>
          <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            Upcoming plans and your booking history
          </p>
        </div>
      )}
      {loading && (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          Loading your bookings…
        </p>
      )}
      {error && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
          <span>Your bookings could not be loaded.</span>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer font-medium underline"
          >
            Retry
          </button>
        </div>
      )}
      {!loading && !error && (
        <div className="mt-4 grid min-w-0 gap-5 lg:grid-cols-2">
          <BookingColumn
            title="Upcoming"
            count={upcoming.length}
            rows={upcoming}
            emptyVariant="upcoming"
            emptyMessage="No upcoming bookings"
            userId={userId}
            isAdmin={isAdmin}
            allowCancel
            onCancel={setTarget}
          />
          <BookingColumn
            title="Past"
            count={past.length}
            rows={past}
            emptyVariant="past"
            emptyMessage="No past bookings"
            userId={userId}
            isAdmin={isAdmin}
            allowCancel={false}
            onCancel={setTarget}
          />
        </div>
      )}

      <CancelBookingDialog
        booking={target}
        pending={cancel.isPending}
        onClose={() => {
          if (!cancel.isPending) {
            setTarget(null);
            setReason("");
          }
        }}
        reason={reason}
        onReason={setReason}
        onConfirm={() => {
          void submitCancel();
        }}
      />
    </section>
  );
}

export function CancelBookingDialog({
  booking,
  pending,
  onClose,
  reason,
  onReason,
  onConfirm,
}: {
  booking: BookingRecord | null;
  pending: boolean;
  onClose: () => void;
  reason: string;
  onReason: (value: string) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "z-[120] flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden p-0 dark:border-slate-700 dark:bg-slate-900",
          // Mobile: full-width bottom sheet
          "left-0 right-0 top-auto bottom-0 max-w-none translate-x-0 translate-y-0 rounded-t-2xl border-x-0 border-b-0",
          "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100",
          // Desktop: centered card
          "sm:left-[50%] sm:right-auto sm:top-[50%] sm:bottom-auto sm:max-w-md sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-2xl sm:border",
          "sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
        )}
      >
        <div
          className="flex shrink-0 justify-center pt-2.5 sm:hidden"
          aria-hidden
        >
          <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        <div className="shrink-0 border-b border-slate-200/80 px-4 pb-3 pt-1 pr-12 sm:px-6 sm:py-4 dark:border-slate-700">
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="font-sans text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
              Cancel booking
            </DialogTitle>
            <DialogDescription className="font-sans text-xs text-slate-500 sm:text-sm dark:text-slate-400">
              This cannot be undone. Enter a short reason to continue.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {booking && (
            <div className="min-w-0 space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-950/50">
              <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Booking
              </p>
              <p className="min-w-0 break-words font-sans text-sm font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                {bookingTitle(booking)}
              </p>
              <p className="min-w-0 break-words font-sans text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                {formatWhen(booking.startDateTime)} – {formatWhen(booking.endDateTime)}
              </p>
              <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                <span>{booking.type === "CLASSROOM" ? "Classroom" : "Facility"}</span>
                {booking.department?.name && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {booking.department.name}
                    </span>
                  </>
                )}
                <>
                  <span aria-hidden>·</span>
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                    {booking.user.fullName}
                  </span>
                </>
              </div>
            </div>
          )}

          <label className="block min-w-0 font-sans text-xs font-medium text-slate-700 dark:text-slate-300">
            Reason
            <textarea
              value={reason}
              onChange={(event) => onReason(event.target.value)}
              rows={4}
              maxLength={500}
              placeholder="Why are you cancelling?"
              className="mt-1.5 min-h-[6.5rem] w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-sans text-base text-slate-800 outline-none focus:border-steel sm:min-h-0 sm:text-sm dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          {reason.trim().length > 0 && reason.trim().length < 3 && (
            <p className="font-sans text-xs text-rose-700 dark:text-rose-300">
              Enter at least 3 characters.
            </p>
          )}
        </div>

        <DialogFooter
          className={cn(
            "shrink-0 gap-2 border-t border-slate-200/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0 sm:px-6 sm:pb-3 dark:border-slate-700",
            "flex flex-col",
          )}
        >
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 font-sans text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-auto sm:rounded-lg dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            Keep booking
          </button>
          <WriteButton
            type="button"
            pending={pending}
            disabled={reason.trim().length < 3}
            onClick={onConfirm}
            className="h-11 w-full cursor-pointer rounded-xl bg-rose-700 px-4 font-sans text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-auto sm:rounded-lg"
          >
            {pending ? "Cancelling…" : "Cancel booking"}
          </WriteButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BookingColumn({
  title,
  count,
  rows,
  emptyVariant,
  emptyMessage,
  userId,
  isAdmin,
  allowCancel,
  onCancel,
}: {
  title: string;
  count: number;
  rows: BookingRecord[];
  emptyVariant: "upcoming" | "past";
  emptyMessage: string;
  userId: string | null;
  isAdmin: boolean;
  allowCancel: boolean;
  onCancel: (booking: BookingRecord) => void;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 p-3 shadow-sm sm:p-4 dark:border-slate-700/80 dark:bg-slate-950/30">
      <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
        <h3 className="min-w-0 truncate font-sans text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
          {title}
        </h3>
        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-sans text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {count}
        </span>
      </div>
      {rows.length === 0 ? (
        <BookingsEmptyState variant={emptyVariant} message={emptyMessage} />
      ) : (
        <ul className="custom-scrollbar max-h-[28rem] space-y-2.5 overflow-x-hidden overflow-y-auto pr-1">
          {rows.map((booking, index) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              index={index}
              canCancel={
                allowCancel &&
                booking.status === "CONFIRMED" &&
                new Date(booking.endDateTime).getTime() > Date.now() &&
                (isAdmin || booking.userId === userId)
              }
              onCancel={onCancel}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function BookingCard({
  booking,
  index,
  canCancel,
  onCancel,
}: {
  booking: BookingRecord;
  index: number;
  canCancel: boolean;
  onCancel: (booking: BookingRecord) => void;
}) {
  const isClassroom = booking.type === "CLASSROOM";
  const TypeIcon = isClassroom ? DoorOpen : Wrench;
  const status = bookingDisplayStatus(booking);

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.24), duration: 0.25 }}
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900/70",
      )}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 hidden size-9 shrink-0 place-items-center rounded-xl bg-navy/5 text-steel sm:grid dark:bg-gold/10 dark:text-gold">
            <TypeIcon className="size-4" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 break-words font-sans text-sm font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
            <span className="mr-1.5 inline-flex size-5 translate-y-0.5 items-center justify-center rounded-md bg-navy/5 text-steel sm:hidden dark:bg-gold/10 dark:text-gold">
              <TypeIcon className="size-3" aria-hidden />
            </span>
            {bookingTitle(booking)}
          </p>
        </div>

        <div className="min-w-0 space-y-1 font-sans text-xs text-slate-500 dark:text-slate-400">
          <p className="flex min-w-0 items-start gap-1.5">
            <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
              {formatWhen(booking.startDateTime)} – {formatWhen(booking.endDateTime)}
            </span>
          </p>
          {booking.isRecurring && (
            <p className="flex items-center gap-1.5">
              <Repeat className="size-3.5 shrink-0" aria-hidden />
              {booking.recurrenceRule === "BIWEEKLY" ? "Biweekly" : "Weekly"}
            </p>
          )}
        </div>

        <div>
          <BookingStatusPill status={status} />
        </div>

        <BookingDetailLines booking={booking} />

        {booking.cancelledReason && (
          <p className="min-w-0 break-words font-sans text-xs text-rose-700 [overflow-wrap:anywhere] dark:text-rose-300">
            Cancellation: {booking.cancelledReason}
          </p>
        )}

        {canCancel && (
          <div className="mt-1 flex justify-stretch border-t border-slate-100 pt-2.5 sm:justify-end dark:border-slate-800">
            <button
              type="button"
              onClick={() => onCancel(booking)}
              className="h-9 w-full cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-8 sm:w-auto dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Cancel booking
            </button>
          </div>
        )}
      </div>
    </motion.li>
  );
}
