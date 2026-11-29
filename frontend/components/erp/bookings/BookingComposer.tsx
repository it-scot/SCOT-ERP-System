"use client";

import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { bookingKeys, useCreateBooking } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MAX_OCCURRENCES,
  bookingWindowOnDate,
  classroomConflicts,
  facilityConflict,
  rangesOverlap,
  fetchBookingsOnDate,
  extraSeatsNote,
  hasProjector,
  intervalOnDate,
  leadTimeLabel,
  leadTimeProblem,
  occurrenceDates,
  slotMissesLeadTime,
  type BookingRecord,
  type BookingType,
  type ClassroomSummary,
  type FacilitySummary,
  type RecurrenceRule,
} from "@/lib/bookings";
import type { TimeSelection } from "@/components/erp/bookings/DayTimeline";

export function BookingComposer({
  open,
  kind,
  date,
  selection,
  rooms,
  facilities,
  dayBookings,
  facilityDayBookings,
  classroomLeadHours,
  classroomLeadReady,
  seatCount,
  userId,
  onClose,
  onClear,
}: {
  open: boolean;
  kind: BookingType;
  date: string;
  selection: TimeSelection;
  rooms: ClassroomSummary[];
  facilities: FacilitySummary[];
  dayBookings: BookingRecord[];
  facilityDayBookings: BookingRecord[];
  classroomLeadHours: number;
  classroomLeadReady: boolean;
  seatCount: number;
  userId: string | null;
  onClose: () => void;
  onClear: () => void;
}) {
  const create = useCreateBooking();
  const [reason, setReason] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [rule, setRule] = useState<RecurrenceRule>("WEEKLY");
  const [countText, setCountText] = useState("4");
  const [addedFacilityIds, setAddedFacilityIds] = useState<string[]>([]);

  const count = Number(countText);
  const countValid = Number.isInteger(count) && count >= 2 && count <= MAX_OCCURRENCES;
  const dates = recurring && countValid ? occurrenceDates(date, rule, count) : [date];
  const extraDates = dates.slice(1);

  const extraQueries = useQueries({
    queries: extraDates.map((day) => ({
      queryKey: bookingKeys.day(day, kind),
      queryFn: () => fetchBookingsOnDate(day, kind),
    })),
  });
  const addonQueries = useQueries({
    queries: extraDates.map((day) => ({
      queryKey: bookingKeys.day(day, "FACILITY" as const),
      queryFn: () => fetchBookingsOnDate(day, "FACILITY"),
      enabled: kind === "CLASSROOM" && addedFacilityIds.length > 0,
    })),
  });

  const extraLoading = extraQueries.some((query) => query.isLoading || query.isFetching);
  const extraError = extraQueries.some((query) => query.isError);
  const addonLoading = addonQueries.some((query) => query.isLoading || query.isFetching);
  const addonError = addonQueries.some((query) => query.isError);

  useEffect(() => {
    if (!open) setAddedFacilityIds([]);
  }, [open]);

  useEffect(() => {
    setAddedFacilityIds((current) =>
      current.filter((id) => {
        const facility = facilities.find((item) => item.id === id);
        return Boolean(facility) && !slotMissesLeadTime(date, selection.startMin, facility!.leadTimeHours);
      }),
    );
  }, [date, facilities, selection.startMin]);

  const selectedRooms = rooms.filter((room) => selection.rowIds.includes(room.id));
  const selectedFacility = facilities.find((facility) => facility.id === selection.rowIds[0]);
  const projectorRequired = selectedRooms.some(hasProjector);
  const reasonOk = !projectorRequired || reason.trim().length >= 3;

  const interval = intervalOnDate(date, selection.startMin, selection.endMin);
  const leadHours =
    kind === "CLASSROOM" ? classroomLeadHours : (selectedFacility?.leadTimeHours ?? 0);
  const leadProblem = leadTimeProblem(interval.start, leadHours);

  const occurrences = useMemo(
    () => [
      { date, bookings: dayBookings },
      ...extraDates.map((day, index) => ({
        date: day,
        bookings: extraQueries[index]?.data ?? [],
      })),
    ],
    [date, dayBookings, extraDates, extraQueries],
  );

  const facilityOccurrences = useMemo(
    () => [
      { date, bookings: facilityDayBookings },
      ...extraDates.map((day, index) => ({
        date: day,
        bookings: addonQueries[index]?.data ?? [],
      })),
    ],
    [addonQueries, date, extraDates, facilityDayBookings],
  );
  const selectedAddons = facilities.filter((facility) => addedFacilityIds.includes(facility.id));
  const roomConflicts =
    kind === "CLASSROOM"
      ? classroomConflicts({
          rooms,
          roomIds: selection.rowIds,
          date,
          startMin: selection.startMin,
          endMin: selection.endMin,
          occurrences,
        })
      : selectedFacility
        ? facilityConflict({
            facility: selectedFacility,
            date,
            startMin: selection.startMin,
            endMin: selection.endMin,
            occurrences,
          })
        : [];
  const addonConflicts =
    kind === "CLASSROOM"
      ? selectedAddons.flatMap((facility) =>
          facilityConflict({
            facility,
            date,
            startMin: selection.startMin,
            endMin: selection.endMin,
            occurrences: facilityOccurrences,
            needed: Math.max(1, selection.rowIds.length),
          }),
        )
      : [];
  const conflicts = [...roomConflicts, ...addonConflicts];

  const leadReady = kind === "FACILITY" || classroomLeadReady;
  const blocked =
    !userId ||
    !leadReady ||
    selection.rowIds.length === 0 ||
    !reasonOk ||
    Boolean(leadProblem) ||
    conflicts.length > 0 ||
    extraLoading ||
    extraError ||
    addonLoading ||
    addonError ||
    (recurring && !countValid) ||
    create.isPending;

  const book = async () => {
    if (!userId || blocked) return;
    const targets = kind === "CLASSROOM" ? selection.rowIds : selection.rowIds.slice(0, 1);
    const failures: string[] = [];
    let created = 0;

    for (const id of targets) {
      const slot = intervalOnDate(date, selection.startMin, selection.endMin);
      const label =
        kind === "CLASSROOM"
          ? (rooms.find((room) => room.id === id)?.name ?? "Classroom")
          : (facilities.find((facility) => facility.id === id)?.name ?? "Facility");
      try {
        const result = await create.mutateAsync({
          userId,
          type: kind,
          classroomId: kind === "CLASSROOM" ? id : undefined,
          facilityTypeId: kind === "FACILITY" ? id : undefined,
          startDateTime: slot.start.toISOString(),
          endDateTime: slot.end.toISOString(),
          ...(kind === "CLASSROOM" ? { seatCount } : {}),
          ...(kind === "CLASSROOM" && addedFacilityIds.length > 0
            ? { facilityTypeIds: addedFacilityIds }
            : {}),
          reason: reason.trim() || undefined,
          isRecurring: recurring,
          ...(recurring ? { recurrenceRule: rule, occurrenceCount: count } : {}),
        });
        const classroomRows = result.bookings.filter((booking) => booking.type === "CLASSROOM");
        created += classroomRows.length > 0 ? classroomRows.length : result.bookings.length;
      } catch (error) {
        const message = error instanceof ApiError || error instanceof Error ? error.message : "Could not book";
        failures.push(`${label}: ${message}`);
      }
    }

    if (failures.length === 0) {
      toast.success(created === 1 ? "Booking confirmed" : `${created} bookings confirmed`);
      setReason("");
      setRecurring(false);
      onClear();
      onClose();
      return;
    }
    if (created > 0) {
      toast.error(`Saved ${created}. ${failures.join(" ")}`);
      onClear();
      onClose();
      return;
    }
    toast.error(failures[0] ?? "Could not create the booking");
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[min(32rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Book
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            Add a reason, and repeat if this should happen again.
          </DialogDescription>
        </DialogHeader>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={recurring}
            onChange={(event) => setRecurring(event.target.checked)}
            className="size-3.5 accent-[#071b3c]"
          />
          Repeat
        </label>
        {recurring && (
          <>
            <select
              value={rule}
              onChange={(event) => setRule(event.target.value as RecurrenceRule)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="BIWEEKLY">Biweekly</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              Times
              <input
                type="number"
                min={2}
                max={MAX_OCCURRENCES}
                value={countText}
                onChange={(event) => setCountText(event.target.value)}
                className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </>
        )}
      </div>
      {recurring && !countValid && (
        <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">Enter 2 to {MAX_OCCURRENCES} occurrences.</p>
      )}

      {kind === "CLASSROOM" && (
        <fieldset className="mt-3">
          <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">Add facilities (optional)</legend>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Selected facilities use this same time. Nothing is added before or after the classroom slot.
          </p>
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {facilities.filter((facility) => facility.isActive).map((facility) => {
              const blockedByLead = slotMissesLeadTime(date, selection.startMin, facility.leadTimeHours);
              const checked = addedFacilityIds.includes(facility.id);
              return (
                <li key={facility.id}>
                  <label
                    className={`flex items-start gap-2 text-xs ${blockedByLead ? "cursor-not-allowed text-slate-400 dark:text-slate-500" : "cursor-pointer text-slate-700 dark:text-slate-200"}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-3.5 accent-[#071b3c]"
                      checked={checked}
                      disabled={blockedByLead}
                      onChange={() => {
                        if (blockedByLead) return;
                        setAddedFacilityIds((current) =>
                          current.includes(facility.id)
                            ? current.filter((id) => id !== facility.id)
                            : [...current, facility.id],
                        );
                      }}
                    />
                    <span>
                      {facility.name}
                      <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                        {blockedByLead
                          ? "Needs more notice than this classroom slot. Book it from the Facilities tab."
                          : leadTimeLabel(facility.leadTimeHours)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {facilities.every((facility) => !facility.isActive) && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No facilities are available to add.</p>
          )}
        </fieldset>
      )}

      <label className="mt-3 block text-xs font-medium text-slate-700 dark:text-slate-300">
        Reason{projectorRequired ? " (required)" : " (optional)"}
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={2000}
          placeholder={projectorRequired ? "Why this projector room is needed" : "Optional note"}
          className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
        />
      </label>
      {kind === "CLASSROOM" &&
        selectedRooms.map((room) => {
          const note = extraSeatsNote(seatCount, room.seats);
          if (!note) return null;
          return (
            <p key={room.id} className="mt-2 text-xs text-amber-800 dark:text-amber-200">
              {room.name}: {note}
            </p>
          );
        })}
      {projectorRequired && reason.trim().length < 3 && (
        <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
          A selected classroom has a built-in Projector, so a reason of at least 3 characters is required.
        </p>
      )}

      {extraError && (
        <p className="mt-3 text-xs text-rose-700 dark:text-rose-300">
          Later dates could not be checked. Fix the connection and try again before booking a series.
        </p>
      )}
      {selectedFacility && (
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
          {Math.max(
            0,
            selectedFacility.availableQuantity -
              dayBookings.filter((booking) => {
                if (booking.facilityTypeId !== selectedFacility.id) return false;
                const window = bookingWindowOnDate(booking, date);
                if (!window) return false;
                return rangesOverlap(selection.startMin, selection.endMin, window.startMin, window.endMin);
              }).length,
          )}{" "}
          of {selectedFacility.availableQuantity} free at this time.
        </p>
      )}
      {conflicts.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {conflicts.map((conflict) => (
            <li key={conflict.key}>{conflict.message}</li>
          ))}
        </ul>
      )}

      <DialogFooter className="gap-2 sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={blocked}
          onClick={() => {
            void book();
          }}
          className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          {create.isPending ? "Booking…" : extraLoading ? "Checking times…" : "Confirm"}
        </button>
      </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
