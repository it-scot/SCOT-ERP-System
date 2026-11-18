"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Clock3, DoorOpen, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useClassroomRooms } from "@/hooks/use-classroom";
import {
  formatBookingDate,
  formatRoomLabel,
  isDateUnavailableForBooking,
  minutesToTime,
  timeToMinutes,
  type BookClassroomPrefill,
  type ClassroomBooking,
} from "@/lib/classroom";
import { getSriLankaHoliday } from "@/lib/sri-lanka-holidays";
import { cn } from "@/lib/utils";

const DAY_START = 8 * 60; // 08:00
const DAY_END = 18 * 60; // 18:00
const SLOT = 30; // minutes

type Tab = "bookings" | "overview";

function buildSlots() {
  const slots: number[] = [];
  for (let t = DAY_START; t < DAY_END; t += SLOT) slots.push(t);
  return slots;
}

const SLOTS = buildSlots();

export function CalendarDayDialog({
  open,
  dateISO,
  bookings,
  actorUserId,
  canBook,
  onClose,
  onSelectBooking,
  onBook,
}: {
  open: boolean;
  dateISO: string | null;
  bookings: ClassroomBooking[];
  actorUserId: string;
  canBook: boolean;
  onClose: () => void;
  onSelectBooking: (booking: ClassroomBooking) => void;
  onBook: (prefill: BookClassroomPrefill) => void;
}) {
  const roomsQuery = useClassroomRooms(false);
  const rooms = roomsQuery.data ?? [];
  const [tab, setTab] = useState<Tab>("bookings");
  const [roomId, setRoomId] = useState<string>("");
  const [selectedSlots, setSelectedSlots] = useState<number[]>([]);

  const holiday = dateISO ? getSriLankaHoliday(dateISO) : undefined;
  const unavailable = dateISO ? isDateUnavailableForBooking(dateISO) : true;
  const dayBookings = useMemo(() => {
    if (!dateISO) return [];
    return [...bookings]
      .filter((b) => b.date.slice(0, 10) === dateISO && b.status === "CONFIRMED")
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [bookings, dateISO]);

  useEffect(() => {
    if (!open) return;
    setTab("bookings");
    setSelectedSlots([]);
    setRoomId((prev) => prev || rooms[0]?.id || "");
  }, [open, dateISO, rooms]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const roomBookings = useMemo(
    () =>
      dayBookings.filter((b) => b.rooms.some((r) => r.roomId === roomId)),
    [dayBookings, roomId],
  );

  const slotState = useMemo(() => {
    const map = new Map<
      number,
      { booked: boolean; booking?: ClassroomBooking }
    >();
    for (const start of SLOTS) {
      const end = start + SLOT;
      const hit = roomBookings.find((b) => {
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        return start < bEnd && bStart < end;
      });
      map.set(start, { booked: Boolean(hit), booking: hit });
    }
    return map;
  }, [roomBookings]);

  const toggleSlot = (start: number) => {
    const state = slotState.get(start);
    if (!state || state.booked || unavailable || !canBook) return;

    setSelectedSlots((prev) => {
      if (prev.includes(start)) {
        return prev.filter((s) => s !== start).sort((a, b) => a - b);
      }
      const next = [...prev, start].sort((a, b) => a - b);
      // Must stay consecutive
      for (let i = 1; i < next.length; i++) {
        if (next[i]! - next[i - 1]! !== SLOT) {
          // restart selection from this slot
          return [start];
        }
      }
      // Reject if any gap is booked
      for (const s of next) {
        if (slotState.get(s)?.booked) return prev;
      }
      return next;
    });
  };

  const selectionRange = useMemo(() => {
    if (selectedSlots.length === 0) return null;
    const start = selectedSlots[0]!;
    const end = selectedSlots[selectedSlots.length - 1]! + SLOT;
    return { startTime: minutesToTime(start), endTime: minutesToTime(end) };
  }, [selectedSlots]);

  const confirmSlots = () => {
    if (!dateISO || !selectionRange || !roomId) return;
    onBook({
      date: dateISO,
      startTime: selectionRange.startTime,
      endTime: selectionRange.endTime,
      roomIds: [roomId],
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && dateISO && (
        <motion.div
          className="fixed inset-0 z-[78] grid place-items-end bg-navy/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-day-title"
            onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.96, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[88vh] sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="calendar-day-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {formatBookingDate(dateISO)}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {dayBookings.length} confirmed booking
                  {dayBookings.length === 1 ? "" : "s"}
                  {holiday ? ` · ${holiday.name}` : ""}
                  {unavailable ? " · not bookable (lead time / freeze)" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex gap-1 border-b px-4 pt-2 sm:px-5">
              {(
                [
                  { id: "bookings", label: "Bookings" },
                  { id: "overview", label: "Day overview" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "rounded-t-lg px-3 py-2 text-xs font-medium transition-colors",
                    tab === t.id
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {tab === "bookings" && (
                <div className="space-y-2">
                  {dayBookings.length === 0 && (
                    <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
                      No confirmed bookings this day.
                    </p>
                  )}
                  {dayBookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onSelectBooking(b);
                        onClose();
                      }}
                      className={cn(
                        "w-full rounded-2xl border border-slate-200/80 bg-white/90 p-3 text-left shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90",
                        b.bookerId === actorUserId &&
                          "border-[#f4b700]/70 bg-gradient-to-br from-amber-50 via-[#f4b700]/15 to-transparent ring-1 ring-[#f4b700]/55 dark:border-[#f4b700]/50 dark:from-amber-950/50 dark:via-[#f4b700]/10 dark:to-transparent dark:ring-[#f4b700]/40",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {b.startTime} – {b.endTime}
                        </p>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          Confirmed
                        </span>
                      </div>
                      <div className="mt-2 grid gap-1.5 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-3">
                        <span className="inline-flex items-center gap-1.5">
                          <DoorOpen className="size-3.5 text-[#224c94]" />
                          {b.rooms.map((r) => formatRoomLabel(r.room)).join(", ")}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5 text-[#224c94]" />
                          {b.booker.fullName}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 className="size-3.5 text-[#224c94]" />
                          {b.seats} seats · {b.department.name}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {tab === "overview" && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">
                      Room
                    </label>
                    <select
                      value={roomId}
                      onChange={(e) => {
                        setRoomId(e.target.value);
                        setSelectedSlots([]);
                      }}
                      className="h-10 w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 text-sm outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90"
                    >
                      {rooms.length === 0 && (
                        <option value="">No rooms</option>
                      )}
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatRoomLabel(r)} (cap {r.capacity})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500">
                        Timeline · 08:00 – 18:00
                      </p>
                      <div className="flex flex-wrap gap-2 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <span className="size-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-800" />{" "}
                          Free
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="size-2.5 rounded-sm bg-blue-400 dark:bg-blue-600" />{" "}
                          Booked
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="size-2.5 rounded-sm bg-[#f4b700]" />{" "}
                          Selected
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-border dark:bg-muted/20">
                      <div
                        className="grid min-w-[640px] gap-1"
                        style={{
                          gridTemplateColumns: `repeat(${SLOTS.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {SLOTS.map((start) => {
                          const state = slotState.get(start)!;
                          const selected = selectedSlots.includes(start);
                          const label = minutesToTime(start);
                          const showLabel = start % 60 === 0;
                          return (
                            <div key={start} className="space-y-1">
                              <div className="h-3 text-center text-[9px] text-slate-400">
                                {showLabel ? label : ""}
                              </div>
                              <button
                                type="button"
                                title={
                                  state.booked
                                    ? `${state.booking?.startTime}–${state.booking?.endTime} · ${state.booking?.booker.fullName}`
                                    : selected
                                      ? "Selected"
                                      : unavailable || !canBook
                                        ? "Not bookable"
                                        : "Free — click to select"
                                }
                                disabled={
                                  state.booked || unavailable || !canBook
                                }
                                onClick={() => toggleSlot(start)}
                                className={cn(
                                  "h-14 w-full rounded-md border text-[9px] font-medium transition-transform",
                                  state.booked
                                    ? "cursor-default border-blue-300 bg-blue-400/90 text-white dark:border-blue-700 dark:bg-blue-600"
                                    : selected
                                      ? "border-amber-400 bg-[#f4b700] text-[#071b3c] hover:scale-[1.02]"
                                      : unavailable || !canBook
                                        ? "cursor-not-allowed border-slate-200 bg-slate-200/70 text-slate-400 dark:border-border dark:bg-muted/40"
                                        : "border-emerald-200 bg-emerald-100 text-emerald-800 hover:scale-[1.02] hover:bg-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
                                )}
                              >
                                {state.booked
                                  ? state.booking?.rooms.find(
                                      (r) => r.roomId === roomId,
                                    )
                                    ? ""
                                    : ""
                                  : selected
                                    ? "✓"
                                    : ""}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {roomBookings.length > 0 && (
                        <ul className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 dark:border-border">
                          {roomBookings.map((b) => (
                            <li key={b.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectBooking(b);
                                  onClose();
                                }}
                                className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-card"
                              >
                                <span className="font-medium">
                                  {b.startTime}–{b.endTime}
                                </span>{" "}
                                · {b.booker.fullName} · {b.reason.slice(0, 60)}
                                {b.reason.length > 60 ? "…" : ""}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {canBook && !unavailable && selectionRange && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/30">
                      <p className="text-sm text-amber-900 dark:text-amber-100">
                        Selected {selectionRange.startTime} –{" "}
                        {selectionRange.endTime}
                      </p>
                      <button
                        type="button"
                        onClick={confirmSlots}
                        className="btn-primary h-9 rounded-lg px-4 text-sm font-medium"
                      >
                        Book these slots
                      </button>
                    </div>
                  )}
                  {canBook && unavailable && (
                    <p className="text-xs text-slate-500">
                      This day is inside the 2-day lead time or Friday weekend
                      freeze — booking is disabled (view only).
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
