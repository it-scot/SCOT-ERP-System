"use client";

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
import { useCancelBooking } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import { bookingReasonText, extraSeatsNote, formatWhen, type BookingRecord } from "@/lib/bookings";
import type { Role } from "@/lib/users";

function bookingTitle(booking: BookingRecord) {
  if (booking.type === "CLASSROOM" && booking.classroom) {
    return `${booking.classroom.name} · ${booking.classroom.location}`;
  }
  return booking.facilityType?.name ?? "Facility";
}

/** Reason, department, who it is for, seats, linked facilities, and the note for one booking. */
export function BookingDetailLines({ booking }: { booking: BookingRecord }) {
  const facilities = (booking.linkedFacilities ?? [])
    .filter((facility) => facility.status === "CONFIRMED" && facility.facilityType)
    .map((facility) =>
      facility.quantity > 1 ? `${facility.facilityType?.name} ×${facility.quantity}` : facility.facilityType?.name,
    )
    .join(", ");
  const reason = bookingReasonText(booking);
  const people = (booking.bookedFor ?? []).map((entry) => entry.user.fullName).join(", ");
  const extra = extraSeatsNote(booking.seatCount, booking.classroom?.seats);
  const line = "mt-1 text-xs text-slate-600 dark:text-slate-300";

  return (
    <>
      {reason && <p className={line}>Reason: {reason}</p>}
      {booking.department && <p className={line}>Department: {booking.department.name}</p>}
      {people && <p className={line}>For: {people}</p>}
      {booking.seatCount != null && <p className={line}>Seats: {booking.seatCount}</p>}
      {extra && <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">{extra}</p>}
      {facilities && <p className={line}>Facilities: {facilities}</p>}
      {booking.specialNote && <p className={line}>Note: {booking.specialNote}</p>}
    </>
  );
}

function StatusPill({ status }: { status: BookingRecord["status"] }) {
  const confirmed = status === "CONFIRMED";
  return (
    <span
      className={
        confirmed
          ? "rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
      }
    >
      {confirmed ? "Confirmed" : "Cancelled"}
    </span>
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
    .filter((booking) => booking.status === "CONFIRMED" && new Date(booking.endDateTime).getTime() > now)
    .sort((a, b) => new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime());
  const past = visibleBookings.filter((booking) => !upcoming.some((item) => item.id === booking.id));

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
    <section className={embedded ? "" : "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/75"}>
      {!embedded && (
        <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">My bookings</h2>
      )}
      {loading && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Loading your bookings…</p>}
      {error && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
          <span>Your bookings could not be loaded.</span>
          <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline">
            Retry
          </button>
        </div>
      )}
      {!loading && !error && visibleBookings.length === 0 && (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">You have no bookings yet.</p>
      )}
      {!loading && !error && visibleBookings.length > 0 && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <BookingColumn
            title="Upcoming"
            rows={upcoming}
            empty="No upcoming bookings."
            userId={userId}
            isAdmin={isAdmin}
            onCancel={setTarget}
          />
          <BookingColumn
            title="Past"
            rows={past}
            empty="No past bookings."
            userId={userId}
            isAdmin={isAdmin}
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel booking</DialogTitle>
          <DialogDescription>
            {booking
              ? `${booking.user.fullName} · ${bookingTitle(booking)} · ${formatWhen(booking.startDateTime)}`
              : "A reason is required."}
          </DialogDescription>
        </DialogHeader>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Reason
          <textarea
            value={reason}
            onChange={(event) => onReason(event.target.value)}
            rows={3}
            maxLength={500}
            className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"
          />
        </label>
        {reason.trim().length > 0 && reason.trim().length < 3 && (
          <p className="text-xs text-rose-700 dark:text-rose-300">Enter at least 3 characters.</p>
        )}
        <DialogFooter>
          <WriteButton
            type="button"
            pending={pending}
            disabled={reason.trim().length < 3}
            onClick={onConfirm}
            className="h-9 cursor-pointer rounded-lg bg-rose-700 px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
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
  rows,
  empty,
  userId,
  isAdmin,
  onCancel,
}: {
  title: string;
  rows: BookingRecord[];
  empty: string;
  userId: string | null;
  isAdmin: boolean;
  onCancel: (booking: BookingRecord) => void;
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
          {rows.map((booking) => {
            const canCancel = booking.status === "CONFIRMED" && (isAdmin || booking.userId === userId);
            return (
              <li
                key={booking.id}
                className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {bookingTitle(booking)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatWhen(booking.startDateTime)} – {formatWhen(booking.endDateTime)}
                      {booking.isRecurring ? ` · ${booking.recurrenceRule === "BIWEEKLY" ? "Biweekly" : "Weekly"}` : ""}
                    </p>
                    <BookingDetailLines booking={booking} />
                    {booking.cancelledReason && (
                      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                        Cancellation: {booking.cancelledReason}
                      </p>
                    )}
                  </div>
                  <StatusPill status={booking.status} />
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => onCancel(booking)}
                    className="mt-2 cursor-pointer text-xs font-medium text-rose-700 hover:underline dark:text-rose-300"
                  >
                    Cancel
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
