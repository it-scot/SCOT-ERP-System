"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  CalendarDays,
  Clock3,
  DoorOpen,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { useCancelBooking } from "@/hooks/use-classroom";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  canCancelAny,
  facilityLabels,
  formatBookingDate,
  formatRoomLabel,
  type ClassroomBooking,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

export function BookingDrawer({
  booking,
  actorUserId,
  actorRole,
  onClose,
}: {
  booking: ClassroomBooking | null;
  actorUserId: string;
  actorRole: DashboardView;
  onClose: () => void;
}) {
  const cancel = useCancelBooking();
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);

  const open = Boolean(booking);
  if (!booking) {
    return null;
  }

  const isOwn = booking.bookerId === actorUserId;
  const isHodDept =
    actorRole === "HOD" && !isOwn && booking.status === "CONFIRMED";
  const canCancel =
    booking.status === "CONFIRMED" &&
    (isOwn || canCancelAny(actorRole) || isHodDept);
  const needsReason = !isOwn;

  const onCancel = async () => {
    if (needsReason && reason.trim().length < 3) return;
    try {
      await cancel.mutateAsync({
        id: booking.id,
        payload: {
          actorUserId,
          actorRole,
          reason: needsReason ? reason.trim() : reason.trim() || undefined,
        },
      });
      setConfirming(false);
      setReason("");
      onClose();
    } catch {
      // Toast from mutation onError. Keep drawer open.
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close drawer"
            className="fixed inset-0 z-[70] bg-navy/30 backdrop-blur-[2px] dark:bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-md flex-col border-l bg-card shadow-2xl"
          >
            <div className="bg-gradient-to-br from-[#071b3c] to-[#224c94] px-5 py-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-white/60">
                    Classroom booking
                  </p>
                  <h2 className="mt-1 font-sans text-lg font-bold tracking-tight">
                    {formatBookingDate(booking.date)}
                  </h2>
                  <p className="mt-1 text-sm text-white/80">
                    {booking.startTime} – {booking.endTime}
                  </p>
                  <span
                    className={cn(
                      "mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-medium",
                      booking.status === "CONFIRMED"
                        ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-50"
                        : "border-rose-300/40 bg-rose-400/20 text-rose-50",
                    )}
                  >
                    {booking.status === "CONFIRMED" ? "Confirmed" : "Cancelled"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid size-8 place-items-center rounded-lg bg-white/10 hover:bg-white/20"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Details
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Meta
                    icon={Users}
                    label="Booked by"
                    value={booking.booker.fullName}
                  />
                  <Meta
                    icon={Building2}
                    label="Department"
                    value={booking.department.name}
                  />
                  <Meta
                    icon={CalendarDays}
                    label="Date"
                    value={formatBookingDate(booking.date)}
                  />
                  <Meta
                    icon={Clock3}
                    label="Time"
                    value={`${booking.startTime} – ${booking.endTime}`}
                  />
                  <Meta icon={Users} label="Seats" value={String(booking.seats)} />
                  <Meta
                    icon={DoorOpen}
                    label="Rooms"
                    value={booking.rooms
                      .map((r) => formatRoomLabel(r.room))
                      .join(", ")}
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Reason
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {booking.reason}
                </p>
                {booking.facilities.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {facilityLabels(
                      booking.facilities,
                      booking.facilitiesOther,
                    ).map((label) => (
                      <span
                        key={label}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-600 dark:border-border dark:bg-muted dark:text-slate-300"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
                {booking.freezeOverrideReason && (
                  <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    Freeze override: {booking.freezeOverrideReason}
                  </p>
                )}
                {booking.status === "CANCELLED" && booking.cancelReason && (
                  <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                    Cancelled
                    {booking.cancelledBy
                      ? ` by ${booking.cancelledBy.fullName}`
                      : ""}
                    : {booking.cancelReason}
                  </p>
                )}
              </section>

              {canCancel && (
                <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
                  {!confirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirming(true)}
                      className="btn-outline h-10 w-full rounded-lg text-sm text-rose-700 dark:text-rose-300"
                    >
                      Cancel booking
                    </button>
                  ) : (
                    <div className="space-y-3">
                      {needsReason && (
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          rows={3}
                          minLength={3}
                          placeholder="Cancellation reason (required)"
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card"
                        />
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirming(false);
                            setReason("");
                          }}
                          className="btn-ghost h-10 flex-1 rounded-lg text-sm"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={
                            cancel.isPending ||
                            (needsReason && reason.trim().length < 3)
                          }
                          onClick={onCancel}
                          className="h-10 flex-1 rounded-lg bg-rose-600 px-3 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {cancel.isPending ? "Cancelling…" : "Confirm cancel"}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Meta({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-[#224c94] dark:text-blue-300" />
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500">{label}</p>
        <p className="truncate text-sm text-slate-800 dark:text-slate-100">
          {value}
        </p>
      </div>
    </div>
  );
}
