"use client";

import {
  Building2,
  CalendarDays,
  Clock3,
  DoorOpen,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCancelBooking } from "@/hooks/use-classroom";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  canCancelAny,
  facilityLabels,
  formatBookingDate,
  formatInCharge,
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cached = useRef<ClassroomBooking | null>(booking);
  if (booking) cached.current = booking;
  const display = booking ?? cached.current;
  const open = Boolean(booking);

  useEffect(() => {
    setReason("");
    setConfirmOpen(false);
  }, [booking?.id]);

  if (!display) return null;

  const isOwn = display.bookerId === actorUserId;
  const isHodDept =
    actorRole === "HOD" && !isOwn && display.status === "CONFIRMED";
  const canCancel =
    display.status === "CONFIRMED" &&
    (isOwn || canCancelAny(actorRole) || isHodDept);
  const reasonOk = reason.trim().length >= 3;

  const onCancel = async () => {
    if (!reasonOk) {
      toast.error("Please enter a cancellation reason (at least 3 characters).");
      return;
    }
    try {
      await cancel.mutateAsync({
        id: display.id,
        payload: {
          actorUserId,
          actorRole,
          reason: reason.trim(),
        },
      });
      setConfirmOpen(false);
      setReason("");
      onClose();
    } catch {
      // Toast from mutation onError. Keep drawer/modal open.
    }
  };

  return (
    <>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        labelledBy="booking-detail-title"
        backdropClassName="z-[85] bg-navy/30 backdrop-blur-[2px] dark:bg-black/50"
        panelClassName="z-[90] max-w-md border-l bg-card"
      >
        <div className="bg-gradient-to-br from-[#071b3c] to-[#224c94] px-5 py-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/60">
                Classroom booking
              </p>
              <h2
                id="booking-detail-title"
                className="mt-1 font-sans text-lg font-bold tracking-tight"
              >
                {formatBookingDate(display.date)}
              </h2>
              <p className="mt-1 text-sm text-white/80">
                {display.startTime} – {display.endTime}
              </p>
              <span
                className={cn(
                  "mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-medium",
                  display.status === "CONFIRMED"
                    ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-50"
                    : "border-rose-300/40 bg-rose-400/20 text-rose-50",
                )}
              >
                {display.status === "CONFIRMED" ? "Confirmed" : "Cancelled"}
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
          {display.status === "CANCELLED" && (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/40">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                Cancellation reason
              </h3>
              <p className="text-sm font-medium text-rose-900 dark:text-rose-100">
                {display.cancelReason?.trim() || "No reason recorded"}
              </p>
              {(display.cancelledBy || display.cancelledAt) && (
                <p className="mt-2 text-[11px] text-rose-700/80 dark:text-rose-300/80">
                  {display.cancelledBy
                    ? `Cancelled by ${display.cancelledBy.fullName}`
                    : "Cancelled"}
                  {display.cancelledAt
                    ? ` · ${new Date(display.cancelledAt).toLocaleString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                </p>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Details
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Meta
                icon={Users}
                label="Booked by"
                value={display.booker.fullName}
              />
              <Meta
                icon={Users}
                label="In charge / Lecturer"
                value={formatInCharge(display)}
              />
              <Meta
                icon={Building2}
                label="Department"
                value={display.department.name}
              />
              <Meta
                icon={CalendarDays}
                label="Date"
                value={formatBookingDate(display.date)}
              />
              <Meta
                icon={Clock3}
                label="Time"
                value={`${display.startTime} – ${display.endTime}`}
              />
              <Meta icon={Users} label="Seats" value={String(display.seats)} />
              <Meta
                icon={DoorOpen}
                label="Rooms"
                value={display.rooms
                  .map((r) => formatRoomLabel(r.room))
                  .join(", ")}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Purpose
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-200">
              {display.reason}
            </p>
            {display.facilities.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {facilityLabels(
                  display.facilities,
                  display.facilitiesOther,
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
            {display.generatorReason && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Generator reason: {display.generatorReason}
              </p>
            )}
            {display.freezeOverrideReason && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Freeze override: {display.freezeOverrideReason}
              </p>
            )}
          </section>

          {canCancel && (
            <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="btn-outline h-10 w-full rounded-lg text-sm text-rose-700 dark:text-rose-300"
              >
                Cancel booking
              </button>
            </section>
          )}
        </div>
      </ViewDrawerChrome>

      <Dialog
        open={confirmOpen && open}
        onOpenChange={(next) => {
          setConfirmOpen(next);
          if (!next) setReason("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this booking?</DialogTitle>
            <DialogDescription>
              {formatBookingDate(display.date)} · {display.startTime}–
              {display.endTime}. A cancellation reason is required.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label
              htmlFor="cancel-reason"
              className="text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Cancellation reason <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="cancel-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              minLength={3}
              required
              placeholder="Explain why this booking is being cancelled…"
              className="w-full rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card dark:text-slate-100"
            />
            {!reasonOk && reason.length > 0 && (
              <p className="text-[11px] text-rose-600">
                Enter at least 3 characters.
              </p>
            )}
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                setConfirmOpen(false);
                setReason("");
              }}
              className="btn-ghost h-10 rounded-lg px-4 text-sm"
            >
              Keep booking
            </button>
            <button
              type="button"
              disabled={cancel.isPending || !reasonOk}
              onClick={() => void onCancel()}
              className="h-10 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {cancel.isPending ? "Cancelling…" : "Confirm cancel"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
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
