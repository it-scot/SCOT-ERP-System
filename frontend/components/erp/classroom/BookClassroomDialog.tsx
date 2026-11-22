"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  InChargeSelect,
  type InChargeMode,
} from "@/components/erp/classroom/InChargeSelect";
import { DatePicker } from "@/components/ui/date-picker";
import { useCreateBooking, useClassroomRooms } from "@/hooks/use-classroom";
import { useUsers } from "@/hooks/use-users";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  canOverrideFreeze,
  earliestBookableDateISO,
  FACILITY_LABELS,
  FACILITY_OPTIONS,
  formatRoomLabel,
  PROGRAM_LABELS,
  PROGRAM_OPTIONS,
  type BookClassroomPrefill,
  type ClassroomFacility,
  type ClassroomProgram,
  type ClassroomRecurrenceFreq,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";
const labelCls = "mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400";

function RequiredMark() {
  return <span className="text-rose-600"> *</span>;
}

function FieldLabel({
  htmlFor,
  required,
  children,
}: {
  htmlFor?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={labelCls} htmlFor={htmlFor}>
      {children}
      {required ? <RequiredMark /> : null}
    </label>
  );
}

export function BookClassroomDialog({
  open,
  bookerId,
  departmentName,
  actorRole,
  prefill,
  onClose,
}: {
  open: boolean;
  bookerId: string;
  departmentName?: string | null;
  actorRole: DashboardView;
  prefill?: BookClassroomPrefill | null;
  onClose: () => void;
}) {
  const roomsQuery = useClassroomRooms(false);
  const staffQuery = useUsers();
  const create = useCreateBooking();
  const minDate = earliestBookableDateISO();
  const canFreeze = canOverrideFreeze(actorRole);

  const [date, setDate] = useState(minDate);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [seats, setSeats] = useState(1);
  const [reason, setReason] = useState("");
  const [program, setProgram] = useState<ClassroomProgram | "">("");
  const [facilities, setFacilities] = useState<ClassroomFacility[]>([]);
  const [facilitiesOther, setFacilitiesOther] = useState("");
  const [generatorReason, setGeneratorReason] = useState("");
  const [inChargeMode, setInChargeMode] = useState<InChargeMode>("staff");
  const [inChargeUserId, setInChargeUserId] = useState(bookerId);
  const [inChargeOther, setInChargeOther] = useState("");
  const [recurrenceFreq, setRecurrenceFreq] =
    useState<ClassroomRecurrenceFreq>("NONE");
  const [recurrenceCount, setRecurrenceCount] = useState(2);
  const [freezeOverrideReason, setFreezeOverrideReason] = useState("");

  useEffect(() => {
    if (!open) return;
    const nextDate =
      prefill?.date && prefill.date >= minDate ? prefill.date : minDate;
    setDate(nextDate);
    setStartTime(prefill?.startTime ?? "09:00");
    setEndTime(prefill?.endTime ?? "11:00");
    setRoomIds(prefill?.roomIds ?? []);
    setSeats(1);
    setReason("");
    setProgram("");
    setFacilities([]);
    setFacilitiesOther("");
    setGeneratorReason("");
    setInChargeMode("staff");
    setInChargeUserId(bookerId);
    setInChargeOther("");
    setRecurrenceFreq("NONE");
    setRecurrenceCount(2);
    setFreezeOverrideReason("");
  }, [open, minDate, prefill, bookerId]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const rooms = roomsQuery.data ?? [];
  const selectedRooms = useMemo(
    () => rooms.filter((r) => roomIds.includes(r.id)),
    [rooms, roomIds],
  );
  const totalCapacity = selectedRooms.reduce((s, r) => s + r.capacity, 0);

  const toggleRoom = (id: string) => {
    setRoomIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleFacility = (f: ClassroomFacility) => {
    setFacilities((prev) => {
      const next = prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f];
      if (!next.includes("GENERATOR")) setGeneratorReason("");
      return next;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomIds.length) {
      toast.error("Please select at least one room.");
      return;
    }
    if (!program) {
      toast.error("Please select a program.");
      return;
    }
    if (facilities.includes("GENERATOR") && generatorReason.trim().length < 3) {
      toast.error("Please enter a generator reason (at least 3 characters).");
      return;
    }
    if (inChargeMode === "other" && inChargeOther.trim().length < 2) {
      toast.error("Please enter the in-charge / lecturer name.");
      return;
    }
    try {
      await create.mutateAsync({
        bookerId,
        date,
        startTime,
        endTime,
        roomIds,
        seats,
        reason: reason.trim(),
        program,
        facilities,
        facilitiesOther: facilities.includes("OTHER")
          ? facilitiesOther.trim()
          : undefined,
        generatorReason: facilities.includes("GENERATOR")
          ? generatorReason.trim()
          : undefined,
        inChargeUserId:
          inChargeMode === "staff" ? inChargeUserId || bookerId : undefined,
        inChargeOther:
          inChargeMode === "other" ? inChargeOther.trim() : undefined,
        recurrenceFreq,
        recurrenceCount:
          recurrenceFreq === "NONE" ? undefined : recurrenceCount,
        freezeOverrideReason: canFreeze
          ? freezeOverrideReason.trim() || undefined
          : undefined,
        actorRole,
      });
      onClose();
    } catch {
      // Toast from mutation onError (e.g. room conflict 409). Keep modal open.
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-end bg-navy/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="book-classroom-title"
            initial={{ scale: 0.96, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="book-classroom-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Book classroom
                </h2>
                <p className="text-xs text-slate-500">
                  Instant confirm · min 2 days ahead
                  {departmentName ? ` · ${departmentName}` : ""}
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

            <form
              onSubmit={submit}
              className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6"
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="cb-date" required>
                    Date
                  </FieldLabel>
                  <DatePicker
                    id="cb-date"
                    min={minDate}
                    required
                    value={date}
                    onChange={setDate}
                    className={field}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="cb-start" required>
                    Start
                  </FieldLabel>
                  <input
                    id="cb-start"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={field}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="cb-end" required>
                    End
                  </FieldLabel>
                  <input
                    id="cb-end"
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={field}
                  />
                </div>
              </div>

              <div>
                <p className={labelCls}>
                  Rooms (multi-select)
                  <RequiredMark />
                </p>
                <div className="grid max-h-40 gap-2 overflow-y-auto rounded-xl border border-slate-200/80 p-2 dark:border-border sm:grid-cols-2">
                  {roomsQuery.isLoading && (
                    <p className="col-span-full p-2 text-xs text-slate-500">
                      Loading rooms…
                    </p>
                  )}
                  {!roomsQuery.isLoading && rooms.length === 0 && (
                    <p className="col-span-full p-2 text-xs text-slate-500">
                      No rooms available.
                    </p>
                  )}
                  {rooms.map((room) => {
                    const checked = roomIds.includes(room.id);
                    return (
                      <label
                        key={room.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-sm transition-colors",
                          checked
                            ? "bg-blue-50 dark:bg-blue-950/40"
                            : "hover:bg-muted/60",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRoom(room.id)}
                          className="mt-1"
                        />
                        <span>
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {formatRoomLabel(room)}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            Capacity {room.capacity}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="cb-program" required>
                    Program
                  </FieldLabel>
                  <select
                    id="cb-program"
                    required
                    value={program}
                    onChange={(e) =>
                      setProgram(e.target.value as ClassroomProgram | "")
                    }
                    className={field}
                  >
                    <option value="" disabled>
                      Select program
                    </option>
                    {PROGRAM_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {PROGRAM_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel htmlFor="cb-seats" required>
                    Seats needed
                    {totalCapacity > 0 ? ` (max ${totalCapacity})` : ""}
                  </FieldLabel>
                  <input
                    id="cb-seats"
                    type="number"
                    min={1}
                    max={totalCapacity || 2000}
                    required
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                    className={field}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Department</label>
                <input
                  disabled
                  value={departmentName ?? "—"}
                  className={cn(field, "opacity-70")}
                />
              </div>

              <div>
                <FieldLabel htmlFor="cb-reason" required>
                  Reason
                </FieldLabel>
                <textarea
                  id="cb-reason"
                  required
                  minLength={3}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200"
                  placeholder="Lecture, exam, workshop…"
                />
              </div>

              <div>
                <FieldLabel required>In charge / Lecturer</FieldLabel>
                <p className="mb-1.5 text-[11px] text-slate-500">
                  Defaults to you. Pick another staff member or Other for a guest.
                </p>
                <InChargeSelect
                  staff={staffQuery.data ?? []}
                  mode={inChargeMode}
                  userId={inChargeUserId}
                  otherName={inChargeOther}
                  onModeChange={setInChargeMode}
                  onUserChange={setInChargeUserId}
                  onOtherChange={setInChargeOther}
                  loading={staffQuery.isLoading}
                />
              </div>

              <div>
                <p className={labelCls}>Facilities</p>
                <div className="flex flex-wrap gap-2">
                  {FACILITY_OPTIONS.map((f) => {
                    const on = facilities.includes(f);
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => toggleFacility(f)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]",
                          on
                            ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                            : "border-slate-200 bg-white text-slate-600 dark:border-border dark:bg-card dark:text-slate-300",
                        )}
                      >
                        {FACILITY_LABELS[f]}
                      </button>
                    );
                  })}
                </div>
                {facilities.includes("GENERATOR") && (
                  <div className="mt-2">
                    <FieldLabel htmlFor="cb-generator-reason" required>
                      Generator reason
                    </FieldLabel>
                    <textarea
                      id="cb-generator-reason"
                      required
                      minLength={3}
                      rows={2}
                      value={generatorReason}
                      onChange={(e) => setGeneratorReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200"
                      placeholder="Why is a generator required?"
                    />
                  </div>
                )}
                {facilities.includes("OTHER") && (
                  <div className="mt-2">
                    <FieldLabel htmlFor="cb-facilities-other" required>
                      Other facility
                    </FieldLabel>
                    <input
                      id="cb-facilities-other"
                      className={field}
                      placeholder="Describe other facility"
                      required
                      minLength={2}
                      value={facilitiesOther}
                      onChange={(e) => setFacilitiesOther(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="cb-recur">Recurring</FieldLabel>
                  <select
                    id="cb-recur"
                    value={recurrenceFreq}
                    onChange={(e) =>
                      setRecurrenceFreq(
                        e.target.value as ClassroomRecurrenceFreq,
                      )
                    }
                    className={field}
                  >
                    <option value="NONE">One-time</option>
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                  </select>
                </div>
                {recurrenceFreq !== "NONE" && (
                  <div>
                    <FieldLabel htmlFor="cb-count" required>
                      Occurrences (max 12)
                    </FieldLabel>
                    <input
                      id="cb-count"
                      type="number"
                      min={1}
                      max={12}
                      required
                      value={recurrenceCount}
                      onChange={(e) =>
                        setRecurrenceCount(Number(e.target.value))
                      }
                      className={field}
                    />
                  </div>
                )}
              </div>

              {canFreeze && (
                <div>
                  <FieldLabel htmlFor="cb-freeze">
                    Freeze override reason (if booking frozen Sat/Sun)
                  </FieldLabel>
                  <input
                    id="cb-freeze"
                    value={freezeOverrideReason}
                    onChange={(e) => setFreezeOverrideReason(e.target.value)}
                    className={field}
                    placeholder="Optional unless Friday freeze applies"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-outline h-10 rounded-lg px-4 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={create.isPending || roomIds.length === 0 || !program}
                  className="btn-primary h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-60"
                >
                  {create.isPending ? "Booking…" : "Confirm booking"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
