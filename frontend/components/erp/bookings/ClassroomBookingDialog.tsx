"use client";

import { useQueries } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { MonitorPlay } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { ClassroomFacilityBadges } from "@/components/erp/classrooms/ClassroomFacilityBadges";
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
  PROJECTOR_REASON_OPTIONS,
  REASON_OPTIONS,
  bookingWindowOnDate,
  classroomConflicts,
  classroomHasProjector,
  extraSeatsNote,
  fetchBookingsOnDate,
  formatDateHeading,
  formatMinutes,
  intervalOnDate,
  leadTimeProblem,
  occurrenceDates,
  rangesOverlap,
  type BookingRecord,
  type BookingReasonType,
  type ClassroomSummary,
  type ProjectorReasonType,
  type RecurrenceRule,
} from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { formatStaffCardName, isInactiveStaff, type Role, type UserListItem } from "@/lib/users";

const fieldClass =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";

type DialogStep = "projector" | BookingWizardStepId;
type ProjectorAnswer = "yes" | "no" | null;
type BookForScope = "department" | "all";

function Required() {
  return (
    <span aria-hidden className="ml-0.5 text-rose-600 dark:text-rose-400">
      *
    </span>
  );
}

function roomFreeInSlot(
  roomId: string,
  date: string,
  startMin: number,
  endMin: number,
  dayBookings: BookingRecord[],
) {
  return !dayBookings.some((booking) => {
    if (booking.classroomId !== roomId || booking.status !== "CONFIRMED") return false;
    const window = bookingWindowOnDate(booking, date);
    if (!window) return false;
    return rangesOverlap(startMin, endMin, window.startMin, window.endMin);
  });
}

/** True when the person is the booker or listed under Book for on an overlapping confirmed booking. */
function personBusyInSlot(
  personId: string,
  date: string,
  startMin: number,
  endMin: number,
  dayBookings: BookingRecord[],
) {
  return dayBookings.some((booking) => {
    if (booking.status !== "CONFIRMED") return false;
    const involved =
      booking.userId === personId ||
      (booking.bookedFor ?? []).some((entry) => entry.user.id === personId);
    if (!involved) return false;
    const window = bookingWindowOnDate(booking, date);
    if (!window) return false;
    return rangesOverlap(startMin, endMin, window.startMin, window.endMin);
  });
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
  actorRole,
  canBookAcrossDepartments = false,
  onClose,
  onClear,
  onRoomsChange,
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
  actorRole?: Role;
  /** DI / HR / Admin: Book for any department, with All / Department toggle. */
  canBookAcrossDepartments?: boolean;
  onClose: () => void;
  onClear: () => void;
  /** Keep the Day timeline selection in sync when the user switches away from a Projector room. */
  onRoomsChange?: (rowIds: string[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[min(42rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg dark:border-slate-700 dark:bg-slate-900">
        <ClassroomBookingForm
          key={selection.rowIds.join(",")}
          date={date}
          selection={selection}
          rooms={rooms}
          dayBookings={dayBookings}
          classroomLeadHours={classroomLeadHours}
          classroomLeadReady={classroomLeadReady}
          userId={userId}
          currentUser={currentUser}
          actorRole={actorRole}
          canBookAcrossDepartments={canBookAcrossDepartments}
          onClose={onClose}
          onClear={onClear}
          onRoomsChange={onRoomsChange}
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
  actorRole,
  canBookAcrossDepartments,
  onClose,
  onClear,
  onRoomsChange,
}: {
  date: string;
  selection: TimeSelection;
  rooms: ClassroomSummary[];
  dayBookings: BookingRecord[];
  classroomLeadHours: number;
  classroomLeadReady: boolean;
  userId: string | null;
  currentUser: UserListItem | null;
  actorRole?: Role;
  canBookAcrossDepartments: boolean;
  onClose: () => void;
  onClear: () => void;
  onRoomsChange?: (rowIds: string[]) => void;
}) {
  const create = useCreateBooking();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();

  const [originalRowIds] = useState(selection.rowIds);
  const initialNeedsProjector = originalRowIds.some((id) =>
    classroomHasProjector(rooms.find((room) => room.id === id)),
  );

  const [activeRowIds, setActiveRowIds] = useState(selection.rowIds);
  const [step, setStep] = useState<DialogStep>(initialNeedsProjector ? "projector" : "details");
  const [projectorAnswer, setProjectorAnswer] = useState<ProjectorAnswer>(null);
  const [projectorReasonType, setProjectorReasonType] = useState<ProjectorReasonType | "">("");
  const [projectorOtherText, setProjectorOtherText] = useState("");
  const [switchRoomId, setSwitchRoomId] = useState("");

  const [reasonType, setReasonType] = useState<BookingReasonType | "">("");
  const [otherText, setOtherText] = useState("");
  const [departmentId, setDepartmentId] = useState(currentUser?.departmentId ?? "");
  const [bookedFor, setBookedFor] = useState<string[]>(
    userId && !currentUser?.isSystemAdmin ? [userId] : [],
  );
  /** Admins default to All — system admin accounts often have no personal department. */
  const [bookForScope, setBookForScope] = useState<BookForScope>(
    canBookAcrossDepartments ? "all" : "department",
  );
  const [seatText, setSeatText] = useState("1");
  const [note, setNote] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [rule, setRule] = useState<RecurrenceRule>("WEEKLY");
  const [countText, setCountText] = useState("4");
  const [submitting, setSubmitting] = useState(false);

  const restrictToDepartment =
    !canBookAcrossDepartments || bookForScope === "department";
  /** Booker's dept when set; otherwise the Department field on the form (admins). */
  const filterDepartmentId = restrictToDepartment
    ? currentUser?.departmentId || departmentId || null
    : null;

  const selectedRooms = rooms.filter((room) => activeRowIds.includes(room.id));
  const needsProjectorReason = selectedRooms.some((room) => classroomHasProjector(room));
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

  /** All campus bookings (classroom + facility) for Book-for availability across repeats. */
  const personDayQueries = useQueries({
    queries: dates.map((day) => ({
      queryKey: ["bookings", "day", day, "ALL"] as const,
      queryFn: () => fetchBookingsOnDate(day),
    })),
  });
  const peopleLoading =
    usersQuery.isLoading ||
    personDayQueries.some((query) => query.isLoading || query.isFetching);

  const people = useMemo<PersonOption[]>(() => {
    const map = new Map<string, PersonOption>();

    const isAvailable = (personId: string) =>
      !dates.some((day, index) => {
        const bookings = personDayQueries[index]?.data ?? [];
        return personBusyInSlot(
          personId,
          day,
          selection.startMin,
          selection.endMin,
          bookings,
        );
      });

    const consider = (user: UserListItem) => {
      if (user.isSystemAdmin) return;
      if (isInactiveStaff(user)) return;
      if (restrictToDepartment) {
        if (!filterDepartmentId) return;
        if (user.departmentId !== filterDepartmentId) return;
      }
      if (!isAvailable(user.id)) return;
      map.set(user.id, {
        id: user.id,
        name: formatStaffCardName(user),
        hint:
          !restrictToDepartment
            ? user.department?.name || user.employeeId || ""
            : user.employeeId ?? user.department?.name ?? "",
      });
    };

    for (const user of usersQuery.data ?? []) {
      consider(user);
    }
    if (currentUser && !currentUser.isSystemAdmin) {
      consider(currentUser);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [
    currentUser,
    dates,
    filterDepartmentId,
    personDayQueries,
    restrictToDepartment,
    selection.endMin,
    selection.startMin,
    usersQuery.data,
  ]);

  useEffect(() => {
    if (peopleLoading) return;
    const allowed = new Set(people.map((person) => person.id));
    setBookedFor((prev) => {
      const next = prev.filter((id) => allowed.has(id));
      if (next.length === prev.length && next.every((id, index) => id === prev[index])) {
        return prev;
      }
      return next;
    });
  }, [people, peopleLoading]);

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
    roomIds: activeRowIds,
    date,
    startMin: selection.startMin,
    endMin: selection.endMin,
    occurrences,
  });

  const alternateRooms = useMemo(() => {
    return rooms
      .filter(
        (room) =>
          room.isActive &&
          !classroomHasProjector(room) &&
          roomFreeInSlot(room.id, date, selection.startMin, selection.endMin, dayBookings),
      )
      .sort((a, b) => {
        const byBuilding = a.location.localeCompare(b.location);
        return byBuilding !== 0 ? byBuilding : a.name.localeCompare(b.name);
      });
  }, [date, dayBookings, rooms, selection.endMin, selection.startMin]);

  const chosenReason: BookingReasonType | null = reasonType === "" ? null : reasonType;
  const otherOk = chosenReason !== "OTHER" || otherText.trim().length >= 3;
  const chosenProjectorReason: ProjectorReasonType | null =
    projectorReasonType === "" ? null : projectorReasonType;
  const projectorOtherOk =
    chosenProjectorReason !== "OTHER" || projectorOtherText.trim().length >= 3;
  const projectorYesReady =
    projectorAnswer === "yes" && chosenProjectorReason !== null && projectorOtherOk;
  const projectorNoReady = projectorAnswer === "no" && Boolean(switchRoomId);

  const blocked =
    !userId ||
    !classroomLeadReady ||
    activeRowIds.length === 0 ||
    chosenReason === null ||
    !otherOk ||
    (needsProjectorReason && (chosenProjectorReason === null || !projectorOtherOk)) ||
    !departmentId ||
    bookedFor.length === 0 ||
    !seatsValid ||
    Boolean(leadProblem) ||
    conflicts.length > 0 ||
    extraLoading ||
    extraError ||
    (recurring && !countValid);

  const applyRoomSwitch = (roomId: string) => {
    setActiveRowIds([roomId]);
    onRoomsChange?.([roomId]);
    setProjectorReasonType("");
    setProjectorOtherText("");
  };

  const continueFromProjector = () => {
    if (projectorAnswer === "yes") {
      if (!projectorYesReady) return;
      setStep("details");
      return;
    }
    if (projectorAnswer === "no") {
      if (!switchRoomId) return;
      applyRoomSwitch(switchRoomId);
      setStep("details");
    }
  };

  const book = async () => {
    if (!userId || blocked || chosenReason === null || seatCount === null || submitting) return;
    if (needsProjectorReason && (chosenProjectorReason === null || !projectorOtherOk)) return;
    const slot = intervalOnDate(date, selection.startMin, selection.endMin);
    const failures: Array<{ room: string; message: string }> = [];
    const succeededRooms: string[] = [];
    const createdBookingIds: string[] = [];
    let created = 0;

    setSubmitting(true);
    try {
      for (const id of activeRowIds) {
        const room = rooms.find((item) => item.id === id);
        const label = room?.name ?? "Classroom";
        const roomNeedsProjector = classroomHasProjector(room);
        try {
          const result = await create.mutateAsync({
            userId,
            ...(canBookAcrossDepartments && actorRole ? { actorRole } : {}),
            type: "CLASSROOM",
            classroomId: id,
            startDateTime: slot.start.toISOString(),
            endDateTime: slot.end.toISOString(),
            seatCount,
            reasonType: chosenReason,
            reason: chosenReason === "OTHER" ? otherText.trim() : undefined,
            ...(roomNeedsProjector && chosenProjectorReason
              ? {
                  projectorReasonType: chosenProjectorReason,
                  projectorReason:
                    chosenProjectorReason === "OTHER" ? projectorOtherText.trim() : undefined,
                }
              : {}),
            departmentId,
            bookedForUserIds: bookedFor,
            specialNote: note.trim() || undefined,
            isRecurring: recurring,
            ...(recurring ? { recurrenceRule: rule, occurrenceCount: count } : {}),
            ...(createdBookingIds.length > 0 ? { siblingBookingIds: createdBookingIds } : {}),
          });
          created += result.bookings.length;
          succeededRooms.push(label);
          for (const createdBooking of result.bookings) {
            createdBookingIds.push(createdBooking.id);
          }
        } catch (error) {
          const message =
            error instanceof ApiError || error instanceof Error ? error.message : "Could not book";
          failures.push({ room: label, message });
        }
      }

      if (failures.length === 0) {
        toast.success(
          succeededRooms.length > 1
            ? `${succeededRooms.length} classrooms booked (${created} slot${created === 1 ? "" : "s"} confirmed)`
            : created === 1
              ? "Booking confirmed"
              : `${created} bookings confirmed`,
        );
        onClear();
        onClose();
        return;
      }

      const failureSummary = failures.map((item) => `${item.room}: ${item.message}`).join(" · ");
      if (succeededRooms.length > 0) {
        toast.success(`Booked: ${succeededRooms.join(", ")}`);
        toast.error(`Could not book ${failureSummary}`);
        onClear();
        onClose();
        return;
      }
      toast.error(failureSummary || "Could not create the booking");
    } finally {
      setSubmitting(false);
    }
  };

  const reasonLabel =
    chosenReason === "OTHER"
      ? otherText.trim()
      : (REASON_OPTIONS.find((option) => option.value === chosenReason)?.label ?? "—");
  const projectorLabel =
    chosenProjectorReason === "OTHER"
      ? projectorOtherText.trim()
      : (PROJECTOR_REASON_OPTIONS.find((option) => option.value === chosenProjectorReason)?.label ??
        null);
  const departmentLabel =
    departments.find((department) => department.id === departmentId)?.name ?? "—";
  const bookedForNames = bookedFor
    .map((id) => people.find((person) => person.id === id)?.name ?? id)
    .join(", ");
  const timeLabel = `${formatDateHeading(date)} · ${formatRange(selection)}`;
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
            {step === "projector"
              ? "Projector check"
              : selectedRooms.length > 1
                ? "Book classrooms"
                : "Book classroom"}
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            {selectedRooms.length > 1
              ? `${selectedRooms.length} classrooms selected · ${formatRange(selection)}`
              : `${selectedRooms[0]?.name ?? "Classroom"} · ${formatRange(selection)}`}
          </DialogDescription>
        </DialogHeader>

        {step !== "projector" && (
          <BookingWizardProgress
            step={step}
            onGoToStep={setStep}
            className="border-0 pb-0"
          />
        )}
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
      <AnimatePresence mode="wait" initial={false}>
      {step === "projector" ? (
        <motion.div
          key="projector"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="space-y-4"
        >
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-4 dark:border-slate-700 dark:bg-slate-950/40">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy text-gold dark:bg-gold/15 dark:text-gold">
                <MonitorPlay className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                  This classroom has a Projector. Do you need it?
                </p>
                <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                  If you do not need a Projector, you can switch to another free room for this time.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setProjectorAnswer("yes");
                setSwitchRoomId("");
              }}
              className={cn(
                "h-11 cursor-pointer rounded-xl border px-3 text-left font-sans text-sm font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98]",
                projectorAnswer === "yes"
                  ? "border-steel bg-steel/10 text-slate-900 dark:border-primary dark:bg-primary/15 dark:text-slate-100"
                  : "border-slate-200 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200",
              )}
            >
              Yes, I need it
            </button>
            <button
              type="button"
              onClick={() => {
                setProjectorAnswer("no");
                setProjectorReasonType("");
                setProjectorOtherText("");
              }}
              className={cn(
                "h-11 cursor-pointer rounded-xl border px-3 text-left font-sans text-sm font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98]",
                projectorAnswer === "no"
                  ? "border-steel bg-steel/10 text-slate-900 dark:border-primary dark:bg-primary/15 dark:text-slate-100"
                  : "border-slate-200 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200",
              )}
            >
              No, switch room
            </button>
          </div>

          {projectorAnswer === "yes" && (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Why do you need the Projector?
                <Required />
                <select
                  value={projectorReasonType}
                  onChange={(event) =>
                    setProjectorReasonType(event.target.value as ProjectorReasonType | "")
                  }
                  className={fieldClass}
                >
                  <option value="">Select a reason</option>
                  {PROJECTOR_REASON_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {projectorReasonType === "OTHER" && (
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Other reason
                  <Required />
                  <input
                    value={projectorOtherText}
                    onChange={(event) => setProjectorOtherText(event.target.value)}
                    maxLength={200}
                    placeholder="Describe why you need the Projector"
                    className={fieldClass}
                  />
                  {projectorOtherText.length > 0 && projectorOtherText.trim().length < 3 && (
                    <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
                      Enter at least 3 characters.
                    </span>
                  )}
                </label>
              )}
            </div>
          )}

          {projectorAnswer === "no" && (
            <div className="space-y-2 rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700">
              <p className="font-sans text-xs font-medium text-slate-700 dark:text-slate-300">
                Available rooms without a Projector
              </p>
              {alternateRooms.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center font-sans text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No free rooms without a Projector for this time slot.
                </p>
              ) : (
                <ul className="custom-scrollbar max-h-56 space-y-2 overflow-y-auto pr-1">
                  {alternateRooms.map((room) => {
                    const selected = switchRoomId === room.id;
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          onClick={() => setSwitchRoomId(room.id)}
                          className={cn(
                            "flex w-full min-w-0 items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                            selected
                              ? "border-steel bg-steel/10 dark:border-primary dark:bg-primary/15"
                              : "border-slate-200/80 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-900",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {room.name}
                            </span>
                            <span className="mt-0.5 block truncate font-sans text-xs text-slate-500 dark:text-slate-400">
                              {room.location} · {room.seats} seats · up to {room.maxSeats}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 size-4 shrink-0 rounded-full border",
                              selected
                                ? "border-steel bg-steel dark:border-primary dark:bg-primary"
                                : "border-slate-300 dark:border-slate-600",
                            )}
                            aria-hidden
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <DialogFooter className="mt-2 gap-2 sm:justify-end">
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
              disabled={
                projectorAnswer === null ||
                (projectorAnswer === "yes" && !projectorYesReady) ||
                (projectorAnswer === "no" && !projectorNoReady)
              }
              onClick={continueFromProjector}
              className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              Continue
            </WriteButton>
          </DialogFooter>
        </motion.div>
      ) : step === "summary" ? (
        <BookingSummaryStep
          key="summary"
          title={
            selectedRooms.length > 1
              ? `Confirm ${selectedRooms.length} classroom bookings`
              : "Confirm classroom booking"
          }
          description="Check the details below, then confirm to create the booking."
          pending={submitting || create.isPending}
          confirmLabel={
            selectedRooms.length > 1
              ? `Confirm ${selectedRooms.length} bookings`
              : "Confirm booking"
          }
          onBack={() => setStep("details")}
          onConfirm={() => {
            void book().catch(() => {
              toast.error("Could not create the booking");
            });
          }}
          rows={[
            {
              label:
                selectedRooms.length > 1
                  ? `Classrooms (${selectedRooms.length})`
                  : "Classroom",
              value: (
                <SelectedClassroomFacilities
                  rooms={selectedRooms}
                  seatCount={seatCount}
                  variant="summary"
                />
              ),
            },
            { label: "Date / time", value: timeLabel },
            { label: "Booked for", value: bookedForNames || "—" },
            { label: "Department", value: departmentLabel },
            { label: "Seats", value: seatSummary },
            { label: "Reason", value: reasonLabel || "—" },
            ...(needsProjectorReason && projectorLabel
              ? [{ label: "Projector", value: projectorLabel }]
              : []),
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
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-950/40">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  {selectedRooms.length > 1
                    ? `Selected classrooms (${selectedRooms.length})`
                    : "Classroom"}
                </p>
                {selectedRooms.length > 1 && (
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-sans text-[10px] font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                    Separate bookings
                  </span>
                )}
              </div>
              <SelectedClassroomFacilities rooms={selectedRooms} variant="form" />
            </div>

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

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Book for
                  <Required />
                </p>
                {canBookAcrossDepartments && (
                  <div
                    role="group"
                    aria-label="Book for scope"
                    className="inline-flex rounded-lg border border-slate-200/80 bg-slate-50 p-0.5 dark:border-slate-600 dark:bg-slate-950/60"
                  >
                    {(
                      [
                        { id: "all" as const, label: "All" },
                        { id: "department" as const, label: "Department" },
                      ] as const
                    ).map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setBookForScope(id)}
                        className={cn(
                          "h-7 cursor-pointer rounded-md px-2.5 text-[11px] font-medium transition-colors",
                          bookForScope === id
                            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <MultiPersonSelect
                label={null}
                options={people}
                value={bookedFor}
                onChange={setBookedFor}
                loading={peopleLoading}
                error={usersQuery.isError}
                emptyMessage={
                  restrictToDepartment && !filterDepartmentId
                    ? "Choose a department above to list available staff."
                    : restrictToDepartment
                      ? "No available colleagues in this department for this slot."
                      : "No available employees for this slot."
                }
              />
            </div>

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

            <div
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 dark:border-rose-900/70 dark:bg-rose-950/40"
              role="note"
            >
              <p className="font-sans text-xs font-medium leading-relaxed text-rose-800 dark:text-rose-200">
                If you need <span className="font-extrabold text-slate-800 dark:text-slate-200">additional equipment</span>, please book it separately through <span className="font-extrabold text-slate-800 dark:text-slate-200">Facility Booking</span>.
                You can select this <span className="font-extrabold text-slate-800 dark:text-slate-200">same classroom booking</span> and book extra facilities from
                there.
              </p>
            </div>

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
            {initialNeedsProjector ? (
              <button
                type="button"
                onClick={() => {
                  setActiveRowIds(originalRowIds);
                  onRoomsChange?.(originalRowIds);
                  setStep("projector");
                }}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
              >
                Cancel
              </button>
            )}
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

/** Classroom name(s) with the same built-in facility badges as the Classrooms page. */
function SelectedClassroomFacilities({
  rooms,
  seatCount,
  variant = "form",
  className,
}: {
  rooms: ClassroomSummary[];
  seatCount?: number | null;
  variant?: "form" | "summary";
  className?: string;
}) {
  if (rooms.length === 0) return null;
  if (rooms.length === 1) {
    const room = rooms[0]!;
    return (
      <div className={cn("min-w-0 space-y-1.5", className)}>
        <p className="font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {room.name}
          <span className="ml-1.5 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
            · {room.location}
          </span>
        </p>
        <ClassroomFacilityBadges facilities={room.builtInFacilities} />
      </div>
    );
  }

  return (
    <ul className={cn("space-y-2", className)}>
      {rooms.map((room, index) => {
        const extra =
          variant === "summary" && seatCount != null
            ? extraSeatsNote(seatCount, room.seats)
            : null;
        return (
          <li
            key={room.id}
            className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/80"
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-navy/10 font-sans text-[11px] font-semibold text-navy dark:bg-gold/15 dark:text-gold">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <p className="font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {room.name}
                  </p>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                    {room.location} · {room.seats} seats (max {room.maxSeats})
                  </span>
                </div>
                {extra && (
                  <p className="font-sans text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {extra}
                  </p>
                )}
                <ClassroomFacilityBadges facilities={room.builtInFacilities} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
