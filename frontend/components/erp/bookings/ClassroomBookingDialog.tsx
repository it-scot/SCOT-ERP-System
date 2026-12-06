"use client";

import { useQueries } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  BookingSummaryStep,
  BookingWizardProgress,
  formatBookingRepeatSummary,
  type BookingWizardStepId,
} from "@/components/erp/bookings/BookingSummaryStep";
import { MultiPersonSelect, type PersonOption } from "@/components/erp/bookings/MultiPersonSelect";
import { RepeatFields } from "@/components/erp/bookings/RepeatFields";
import type { TimeSelection } from "@/components/erp/bookings/DayTimeline";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { bookingKeys, useCreateBooking } from "@/hooks/use-bookings";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import { ApiError } from "@/lib/api";
import {
  MAX_OCCURRENCES,
  REASON_OPTIONS,
  classroomConflicts,
  extraSeatsNote,
  fetchBookingsOnDate,
  formatDateHeading,
  formatMinutes,
  intervalOnDate,
  leadTimeProblem,
  occurrenceDates,
  type BookingRecord,
  type BookingReasonType,
  type ClassroomSummary,
  type RecurrenceRule,
} from "@/lib/bookings";
import type { UserListItem } from "@/lib/users";

const fieldClass =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";

function Required() {
  return (
    <span aria-hidden className="ml-0.5 text-rose-600 dark:text-rose-400">
      *
    </span>
  );
}

export function ClassroomBookingDialog({
  open,
  date,
  selection,
  rooms,
  dayBookings,
  classroomLeadHours,
  classroomLeadReady,
  userId,
  currentUser,
  onClose,
  onClear,
}: {
  open: boolean;
  date: string;
  selection: TimeSelection;
  rooms: ClassroomSummary[];
  dayBookings: BookingRecord[];
  classroomLeadHours: number;
  classroomLeadReady: boolean;
  userId: string | null;
  currentUser: UserListItem | null;
  onClose: () => void;
  onClear: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[min(42rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg dark:border-slate-700 dark:bg-slate-900">
        <ClassroomBookingForm
          date={date}
          selection={selection}
          rooms={rooms}
          dayBookings={dayBookings}
          classroomLeadHours={classroomLeadHours}
          classroomLeadReady={classroomLeadReady}
          userId={userId}
          currentUser={currentUser}
          onClose={onClose}
          onClear={onClear}
        />
      </DialogContent>
    </Dialog>
  );
}

function ClassroomBookingForm({
  date,
  selection,
  rooms,
  dayBookings,
  classroomLeadHours,
  classroomLeadReady,
  userId,
  currentUser,
  onClose,
  onClear,
}: {
  date: string;
  selection: TimeSelection;
  rooms: ClassroomSummary[];
  dayBookings: BookingRecord[];
  classroomLeadHours: number;
  classroomLeadReady: boolean;
  userId: string | null;
  currentUser: UserListItem | null;
  onClose: () => void;
  onClear: () => void;
}) {
  const create = useCreateBooking();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();

  const [reasonType, setReasonType] = useState<BookingReasonType | "">("");
  const [otherText, setOtherText] = useState("");
  const [departmentId, setDepartmentId] = useState(currentUser?.departmentId ?? "");
  const [bookedFor, setBookedFor] = useState<string[]>(userId ? [userId] : []);
  const [seatText, setSeatText] = useState("1");
  const [note, setNote] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [rule, setRule] = useState<RecurrenceRule>("WEEKLY");
  const [countText, setCountText] = useState("4");
  const [step, setStep] = useState<BookingWizardStepId>("details");

  const selectedRooms = rooms.filter((room) => selection.rowIds.includes(room.id));
  const maxSeats = selectedRooms.length > 0 ? Math.min(...selectedRooms.map((room) => room.maxSeats)) : 1;
  const seatCount = /^\d+$/.test(seatText.trim()) ? Number(seatText.trim()) : null;
  const seatsValid = seatCount !== null && seatCount >= 1 && seatCount <= maxSeats;

  const count = Number(countText);
  const countValid = Number.isInteger(count) && count >= 2 && count <= MAX_OCCURRENCES;
  const dates = recurring && countValid ? occurrenceDates(date, rule, count) : [date];
  const extraDates = dates.slice(1);

  const extraQueries = useQueries({
    queries: extraDates.map((day) => ({
      queryKey: bookingKeys.day(day, "CLASSROOM"),
      queryFn: () => fetchBookingsOnDate(day, "CLASSROOM"),
    })),
  });
  const extraLoading = extraQueries.some((query) => query.isLoading || query.isFetching);
  const extraError = extraQueries.some((query) => query.isError);

  const people = useMemo<PersonOption[]>(() => {
    const map = new Map<string, PersonOption>();
    for (const user of usersQuery.data ?? []) {
      map.set(user.id, { id: user.id, name: user.fullName, hint: user.employeeId ?? user.department?.name ?? "" });
    }
    if (currentUser && !map.has(currentUser.id)) {
      map.set(currentUser.id, {
        id: currentUser.id,
        name: currentUser.fullName,
        hint: currentUser.employeeId ?? currentUser.department?.name ?? "",
      });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [currentUser, usersQuery.data]);

  const departments = (departmentsQuery.data ?? []).filter((department) => department.isActive);

  const interval = intervalOnDate(date, selection.startMin, selection.endMin);
  const leadProblem = leadTimeProblem(interval.start, classroomLeadHours);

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
  const conflicts = classroomConflicts({
    rooms,
    roomIds: selection.rowIds,
    date,
    startMin: selection.startMin,
    endMin: selection.endMin,
    occurrences,
  });

  const chosenReason: BookingReasonType | null = reasonType === "" ? null : reasonType;
  const otherOk = chosenReason !== "OTHER" || otherText.trim().length >= 3;
  const blocked =
    !userId ||
    !classroomLeadReady ||
    selection.rowIds.length === 0 ||
    chosenReason === null ||
    !otherOk ||
    !departmentId ||
    bookedFor.length === 0 ||
    !seatsValid ||
    Boolean(leadProblem) ||
    conflicts.length > 0 ||
    extraLoading ||
    extraError ||
    (recurring && !countValid);

  const book = async () => {
    if (!userId || blocked || chosenReason === null || seatCount === null) return;
    const slot = intervalOnDate(date, selection.startMin, selection.endMin);
    const failures: string[] = [];
    let created = 0;

    for (const id of selection.rowIds) {
      const label = rooms.find((room) => room.id === id)?.name ?? "Classroom";
      try {
        const result = await create.mutateAsync({
          userId,
          type: "CLASSROOM",
          classroomId: id,
          startDateTime: slot.start.toISOString(),
          endDateTime: slot.end.toISOString(),
          seatCount,
          reasonType: chosenReason,
          reason: chosenReason === "OTHER" ? otherText.trim() : undefined,
          departmentId,
          bookedForUserIds: bookedFor,
          specialNote: note.trim() || undefined,
          isRecurring: recurring,
          ...(recurring ? { recurrenceRule: rule, occurrenceCount: count } : {}),
        });
        created += result.bookings.length;
      } catch (error) {
        const message = error instanceof ApiError || error instanceof Error ? error.message : "Could not book";
        failures.push(`${label}: ${message}`);
      }
    }

    if (failures.length === 0) {
      toast.success(created === 1 ? "Booking confirmed" : `${created} bookings confirmed`);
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

  const reasonLabel =
    chosenReason === "OTHER"
      ? otherText.trim()
      : (REASON_OPTIONS.find((option) => option.value === chosenReason)?.label ?? "—");
  const departmentLabel =
    departments.find((department) => department.id === departmentId)?.name ?? "—";
  const bookedForNames = bookedFor
    .map((id) => people.find((person) => person.id === id)?.name ?? id)
    .join(", ");
  const timeLabel = `${formatDateHeading(date)} · ${formatRange(selection)}`;
  const roomLabel = selectedRooms.map((room) => room.name).join(", ") || "Classroom";
  const seatSummary =
    seatCount === null
      ? "—"
      : selectedRooms.length === 1
        ? `${seatCount} seat${seatCount === 1 ? "" : "s"}${
            extraSeatsNote(seatCount, selectedRooms[0]!.seats)
              ? ` · ${extraSeatsNote(seatCount, selectedRooms[0]!.seats)}`
              : ""
          }`
        : `${seatCount} seats (each room)`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b border-slate-200/80 bg-background px-6 pb-3 pt-6 pr-12 dark:border-slate-700 dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Book classroom
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            {selectedRooms.map((room) => room.name).join(", ")} · {formatRange(selection)}
          </DialogDescription>
        </DialogHeader>

        <BookingWizardProgress
          step={step}
          onGoToStep={setStep}
          className="border-0 pb-0"
        />
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
      <AnimatePresence mode="wait" initial={false}>
      {step === "summary" ? (
        <BookingSummaryStep
          key="summary"
          title="Confirm classroom booking"
          description="Check the details below, then confirm to create the booking."
          pending={create.isPending}
          onBack={() => setStep("details")}
          onConfirm={() => {
            void book().catch(() => {
              toast.error("Could not create the booking");
            });
          }}
          rows={[
            { label: "Booking", value: roomLabel },
            { label: "Date / time", value: timeLabel },
            { label: "Booked for", value: bookedForNames || "—" },
            { label: "Department", value: departmentLabel },
            { label: "Seats", value: seatSummary },
            { label: "Reason", value: reasonLabel || "—" },
            ...(note.trim()
              ? [{ label: "Note", value: note.trim() }]
              : []),
            {
              label: "Repeat",
              value: formatBookingRepeatSummary({
                recurring,
                rule,
                count,
                dates,
                formatDate: formatDateHeading,
              }),
            },
          ]}
        />
      ) : (
        <motion.div
          key="details"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason
              <Required />
              <select
                value={reasonType}
                onChange={(event) => setReasonType(event.target.value as BookingReasonType | "")}
                className={fieldClass}
              >
                <option value="">Select a reason</option>
                {REASON_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {reasonType === "OTHER" && (
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Other reason
                <Required />
                <input
                  value={otherText}
                  onChange={(event) => setOtherText(event.target.value)}
                  maxLength={200}
                  placeholder="Describe the reason"
                  className={fieldClass}
                />
                {otherText.length > 0 && otherText.trim().length < 3 && (
                  <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
                    Enter at least 3 characters.
                  </span>
                )}
              </label>
            )}

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Department
              <Required />
              <select
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
                disabled={departmentsQuery.isLoading}
                className={fieldClass}
              >
                <option value="">
                  {departmentsQuery.isLoading ? "Loading departments…" : "Select a department"}
                </option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
              {departmentsQuery.isError && (
                <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
                  Departments could not be loaded.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      void departmentsQuery.refetch();
                    }}
                    className="cursor-pointer font-medium underline"
                  >
                    Retry
                  </button>
                </span>
              )}
            </label>

            <MultiPersonSelect
              label={
                <>
                  Book for
                  <Required />
                </>
              }
              options={people}
              value={bookedFor}
              onChange={setBookedFor}
              loading={usersQuery.isLoading}
              error={usersQuery.isError}
            />

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Seats
              <Required />
              <input
                type="number"
                min={1}
                max={maxSeats}
                value={seatText}
                onChange={(event) => setSeatText(event.target.value)}
                className={fieldClass}
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {selectedRooms.length > 1
                  ? `Up to ${maxSeats} (the smallest selected room).`
                  : `Up to ${maxSeats}.`}
              </span>
              {!seatsValid && seatText.length > 0 && (
                <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
                  Enter a whole number from 1 to {maxSeats}.
                </span>
              )}
            </label>
            {seatsValid &&
              selectedRooms.map((room) => {
                const extra = extraSeatsNote(seatCount, room.seats);
                if (!extra) return null;
                return (
                  <p key={room.id} className="text-xs text-amber-800 dark:text-amber-200">
                    {room.name}: {extra}
                  </p>
                );
              })}

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Special note (optional)
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={1000}
                className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>

            <RepeatFields
              recurring={recurring}
              rule={rule}
              countText={countText}
              countValid={countValid}
              onRecurring={setRecurring}
              onRule={setRule}
              onCountText={setCountText}
            />
          </div>

          {extraError && (
            <p className="mt-3 text-xs text-rose-700 dark:text-rose-300">
              Later dates could not be checked. Fix the connection and try again before booking a series.
            </p>
          )}
          {conflicts.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              {conflicts.map((conflict) => (
                <li key={conflict.key}>{conflict.message}</li>
              ))}
            </ul>
          )}

          <DialogFooter className="mt-4 gap-2 sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Cancel
            </button>
            <WriteButton
              type="button"
              pending={false}
              disabled={blocked}
              onClick={() => setStep("summary")}
              className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              {extraLoading ? "Checking times…" : "Next"}
            </WriteButton>
          </DialogFooter>
        </motion.div>
      )}
      </AnimatePresence>
      </div>
    </div>
  );
}

function formatRange(selection: TimeSelection) {
  return `${formatMinutes(selection.startMin)} – ${formatMinutes(selection.endMin)}`;
}
