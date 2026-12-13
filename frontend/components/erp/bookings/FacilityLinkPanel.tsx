"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CalendarClock, Link2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  BookingSummaryStep,
  BookingWizardProgress,
  type BookingWizardStepId,
} from "@/components/erp/bookings/BookingSummaryStep";
import { ClassroomFacilityBadges } from "@/components/erp/classrooms/ClassroomFacilityBadges";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { bookingKeys, useAddLinkedFacilities } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  bookingReasonText,
  bookingWindowOnDate,
  colomboDateKey,
  facilityUnitsTaken,
  fetchBookingsOnDate,
  formatWhen,
  leadTimeLabel,
  type BookingRecord,
  type FacilitySummary,
} from "@/lib/bookings";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

/** The signed-in user's confirmed classroom bookings that have not ended yet, soonest first. */
export function upcomingClassroomBookings(bookings: BookingRecord[], now = Date.now()) {
  return bookings
    .filter(
      (booking) =>
        booking.type === "CLASSROOM" &&
        booking.status === "CONFIRMED" &&
        new Date(booking.endDateTime).getTime() > now,
    )
    .sort((a, b) => new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime());
}

/** Facilities already confirmed on this classroom booking. */
function linkedOn(booking: BookingRecord) {
  return booking.linkedFacilities.filter((linked) => linked.status === "CONFIRMED" && linked.facilityType);
}

/** Why a facility cannot be added to this classroom booking, or null when it can (availability is checked separately). */
export function facilityLinkProblem(facility: FacilitySummary, booking: BookingRecord, now = Date.now()) {
  if (!facility.isActive) return "Not available for booking.";
  if (linkedOn(booking).some((linked) => linked.facilityType?.id === facility.id)) return "Already added.";
  const earliest = now + facility.leadTimeHours * 60 * 60 * 1000;
  if (new Date(booking.startDateTime).getTime() < earliest) {
    return `Needs more notice than this booking allows (${leadTimeLabel(facility.leadTimeHours).toLowerCase()}).`;
  }
  return null;
}

/** The first thing shown on the Facilities tab, before any time is selected. */
export function FacilityModeChoice({
  linkDescription,
  linkDisabled,
  onLink,
  onSeparate,
}: {
  linkDescription: string;
  linkDisabled: boolean;
  onLink: () => void;
  onSeparate: () => void;
}) {
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <ChoiceCard
        icon={Link2}
        title="Link to existing classroom booking"
        description={linkDescription}
        disabled={linkDisabled}
        onClick={onLink}
      />
      <ChoiceCard
        icon={CalendarClock}
        title="Book separately"
        description="Pick the facility and the time yourself on the schedule."
        onClick={onSeparate}
      />
    </div>
  );
}

/**
 * Add facilities to one of the user's upcoming classroom bookings. No time selection:
 * every facility uses that booking's start and end.
 */
export function FacilityLinkPanel({
  facilities,
  classroomBookings,
  loading,
  error,
  userId,
  /** When opening from a booking detail, pre-select that classroom booking. */
  initialPickedId = null,
  onRetry,
  onBack,
  onLinked,
}: {
  facilities: FacilitySummary[];
  classroomBookings: BookingRecord[];
  loading: boolean;
  error: boolean;
  userId: string | null;
  initialPickedId?: string | null;
  onRetry: () => void;
  onBack: () => void;
  onLinked: () => void;
}) {
  const add = useAddLinkedFacilities();
  const [pickedId, setPickedId] = useState<string | null>(initialPickedId ?? null);
  /** Chosen facility id → quantity as typed. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  /** Null means "use the classroom booking's reason". */
  const [reasonDraft, setReasonDraft] = useState<string | null>(null);
  const [step, setStep] = useState<BookingWizardStepId>("details");
  const [duplicateConfirmOpen, setDuplicateConfirmOpen] = useState(false);
  const [now] = useState(() => Date.now());

  const picked = classroomBookings.find((booking) => booking.id === pickedId) ?? null;
  const pickedDate = picked ? colomboDateKey(new Date(picked.startDateTime)) : null;
  const window = picked && pickedDate ? bookingWindowOnDate(picked, pickedDate) : null;
  const dayQuery = useQuery({
    queryKey: bookingKeys.day(pickedDate ?? "", "FACILITY"),
    queryFn: () => fetchBookingsOnDate(pickedDate as string, "FACILITY"),
    enabled: Boolean(pickedDate),
  });

  const reason = reasonDraft ?? (picked ? (bookingReasonText(picked) ?? "") : "");
  const reasonValid = reason.trim().length >= 3;

  /** Free units of one facility during the picked booking, or null until the day has loaded. */
  const freeFor = (facility: FacilitySummary) => {
    if (!pickedDate || !window || !dayQuery.data) return null;
    return Math.max(
      0,
      facility.availableQuantity -
        facilityUnitsTaken(dayQuery.data, facility.id, pickedDate, window.startMin, window.endMin),
    );
  };

  const rows = facilities.map((facility) => {
    const problem = picked ? facilityLinkProblem(facility, picked, now) : null;
    const free = freeFor(facility);
    const full = problem === null && free !== null && free < 1;
    return { facility, problem: problem ?? (full ? "No units free at this time." : null), free };
  });

  const selectedIds = Object.keys(chosen);
  const quantities = selectedIds.map((id) => {
    const row = rows.find((item) => item.facility.id === id);
    const text = chosen[id]?.trim() ?? "";
    const value = /^\d+$/.test(text) ? Number(text) : null;
    const valid = value !== null && value >= 1 && (row?.free == null || value <= row.free);
    return { id, value, valid };
  });

  const blocked =
    !userId ||
    !picked ||
    selectedIds.length === 0 ||
    quantities.some((item) => !item.valid) ||
    !reasonValid ||
    dayQuery.isLoading ||
    dayQuery.isError;

  const pick = (id: string) => {
    if (id === pickedId) return;
    setPickedId(id);
    setChosen({});
    setReasonDraft(null);
    setStep("details");
  };

  const toggle = (id: string, on: boolean) => {
    setChosen((current) => {
      const next = { ...current };
      if (on) next[id] = "1";
      else delete next[id];
      return next;
    });
  };

  const confirm = async () => {
    if (!userId || !picked || blocked) return;
    try {
      const result = await add.mutateAsync({
        classroomBookingId: picked.id,
        payload: {
          userId,
          reason: reason.trim(),
          facilities: quantities.map((item) => ({ facilityTypeId: item.id, quantity: item.value as number })),
        },
      });
      toast.success(
        result.bookings.length === 1
          ? "Facility added to your classroom booking"
          : `${result.bookings.length} facilities added to your classroom booking`,
      );
      onLinked();
    } catch (caught) {
      const message = caught instanceof ApiError || caught instanceof Error ? caught.message : "Could not add the facilities";
      toast.error(message);
    }
  };

  const facilitySummary = quantities
    .map((item) => {
      const name = facilities.find((facility) => facility.id === item.id)?.name ?? "Facility";
      return item.value && item.value > 1 ? `${name} ×${item.value}` : name;
    })
    .join(", ");
  const classroomBuiltIns = picked?.classroom?.builtInFacilities ?? [];
  const isClassroomBuiltIn = (facility: FacilitySummary) =>
    classroomBuiltIns.some(
      (builtIn) => builtIn.id === facility.id || builtIn.name === facility.name,
    );
  const builtInRows = rows.filter(({ facility }) => isClassroomBuiltIn(facility));
  const otherRows = rows.filter(({ facility }) => !isClassroomBuiltIn(facility));
  const duplicateFacilityNames = [
    ...new Set(
      quantities
        .map((item) => facilities.find((facility) => facility.id === item.id))
        .filter((facility): facility is FacilitySummary => Boolean(facility))
        .filter((facility) =>
          classroomBuiltIns.some(
            (builtIn) => builtIn.id === facility.id || builtIn.name === facility.name,
          ),
        )
        .map((facility) => facility.name),
    ),
  ];
  const classroomLabel = picked?.classroom
    ? `${picked.classroom.name} · ${picked.classroom.location}`
    : "Classroom booking";
  const bookedForNames =
    picked?.bookedFor?.map((entry) => formatStaffCardName(entry.user)).filter(Boolean).join(", ") || "—";

  const goToSummary = () => setStep("summary");

  const handleNext = () => {
    if (blocked) return;
    if (duplicateFacilityNames.length > 0) {
      setDuplicateConfirmOpen(true);
      return;
    }
    goToSummary();
  };

  return (
    <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/75">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Link to existing classroom booking
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every facility uses the same start and end as the classroom booking you pick.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-600 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back
        </button>
      </div>

      <div className="mt-4">
        <BookingWizardProgress step={step} onGoToStep={setStep} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === "summary" ? (
          <BookingSummaryStep
            key="summary"
            className="mt-4"
            title="Confirm linked facilities"
            description="These facilities will use the classroom booking’s time window."
            pending={add.isPending}
            pendingLabel="Adding…"
            confirmLabel="Confirm booking"
            onBack={() => setStep("details")}
            onConfirm={() => {
              void confirm().catch(() => {
                toast.error("Could not add the facilities");
              });
            }}
            rows={[
              {
                label: "Adding to",
                value: (
                  <div className="space-y-1.5">
                    <p>{classroomLabel}</p>
                    <ClassroomFacilityBadges facilities={classroomBuiltIns} />
                  </div>
                ),
              },
              {
                label: "Date / time",
                value: picked
                  ? `${formatWhen(picked.startDateTime)} – ${formatWhen(picked.endDateTime)}`
                  : "—",
              },
              { label: "Facilities", value: facilitySummary || "—" },
              { label: "Booked for", value: bookedForNames },
              { label: "Reason", value: reason.trim() || "—" },
            ]}
          />
        ) : (
          <motion.div
            key="details"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mt-4"
          >
      <h4 className="text-xs font-medium text-slate-600 dark:text-slate-300">
        1. Classroom booking<span className="text-rose-500"> *</span>
      </h4>
      {loading && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Loading your classroom bookings…</p>}
      {error && !loading && (
        <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          Your bookings could not be loaded.{" "}
          <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline">
            Retry
          </button>
        </p>
      )}
      {!loading && !error && classroomBookings.length === 0 && (
        <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          You have no upcoming classroom bookings. Book a classroom first, or choose Book separately.
        </p>
      )}
      {classroomBookings.length > 0 && (
        <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
          {classroomBookings.map((booking) => {
            const active = booking.id === pickedId;
            const started = new Date(booking.startDateTime).getTime() <= now;
            const already = linkedOn(booking);
            return (
              <li key={booking.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => pick(booking.id)}
                  className={cn(
                    "w-full cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors",
                    active
                      ? "border-gold bg-gold/10 dark:border-gold/60"
                      : "border-slate-200/80 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:bg-slate-800/60",
                  )}
                >
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {booking.classroom ? `${booking.classroom.name} · ${booking.classroom.location}` : "Classroom"}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    {formatWhen(booking.startDateTime)} – {formatWhen(booking.endDateTime)}
                    {started ? " · In progress" : ""}
                  </span>
                  <ClassroomFacilityBadges
                    className="mt-1.5"
                    facilities={booking.classroom?.builtInFacilities ?? []}
                  />
                  {already.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Already linked:</span>
                      {already.map((linked) => (
                        <span
                          key={linked.id}
                          className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          {linked.facilityType?.name}
                          {linked.quantity > 1 ? ` ×${linked.quantity}` : ""}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h4 className="mt-5 text-xs font-medium text-slate-600 dark:text-slate-300">
        2. Additional facilities<span className="text-rose-500"> *</span>
      </h4>
      {!picked && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Choose a classroom booking first.</p>
      )}
      {picked && dayQuery.isLoading && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Checking availability…</p>
      )}
      {picked && dayQuery.isError && (
        <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
          Availability could not be checked.{" "}
          <button
            type="button"
            onClick={() => {
              void dayQuery.refetch();
            }}
            className="cursor-pointer font-medium underline"
          >
            Retry
          </button>
        </p>
      )}
      {picked && facilities.length === 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No facilities are set up yet.</p>
      )}
      {picked && facilities.length > 0 && (
        <div className="mt-2 space-y-3">
          {builtInRows.length > 0 && (
            <FacilityGroup
              title="Already in this classroom"
              rows={builtInRows}
              isBuiltIn
              chosen={chosen}
              quantities={quantities}
              dayBusy={dayQuery.isLoading || dayQuery.isError}
              onToggle={toggle}
              onQuantity={(id, value) =>
                setChosen((current) => ({ ...current, [id]: value }))
              }
            />
          )}
          {otherRows.length > 0 && (
            <FacilityGroup
              title="Other facilities"
              rows={otherRows}
              isBuiltIn={false}
              chosen={chosen}
              quantities={quantities}
              dayBusy={dayQuery.isLoading || dayQuery.isError}
              onToggle={toggle}
              onQuantity={(id, value) =>
                setChosen((current) => ({ ...current, [id]: value }))
              }
            />
          )}
        </div>
      )}

      <label className="mt-5 block text-xs font-medium text-slate-600 dark:text-slate-300">
        3. Reason<span className="text-rose-500"> *</span>
        <textarea
          value={reason}
          onChange={(event) => setReasonDraft(event.target.value)}
          rows={2}
          maxLength={2000}
          disabled={!picked}
          placeholder={picked ? "Reason" : "Choose a classroom booking first"}
          className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-steel disabled:opacity-60 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
        />
        {picked && reason.trim().length > 0 && !reasonValid && (
          <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
            Enter at least 3 characters.
          </span>
        )}
        {picked && reason.trim().length === 0 && (
          <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
            Reason is required.
          </span>
        )}
      </label>

      <div className="mt-4 flex justify-end">
        <WriteButton
          type="button"
          pending={false}
          disabled={blocked}
          onClick={handleNext}
          className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          Next
        </WriteButton>
      </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AlertDialog
        open={duplicateConfirmOpen}
        onOpenChange={(open) => {
          if (!open) setDuplicateConfirmOpen(false);
        }}
      >
        <AlertDialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-sans text-slate-900 dark:text-slate-100">
              Duplicate facilities
            </AlertDialogTitle>
            <AlertDialogDescription className="font-sans text-slate-500 dark:text-slate-400">
              {duplicateFacilityMessage(duplicateFacilityNames)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {duplicateFacilityNames.length > 0 && (
            <ul className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-900 dark:bg-amber-950/40">
              {duplicateFacilityNames.map((name) => (
                <li
                  key={name}
                  className="font-sans text-sm font-medium text-amber-900 dark:text-amber-100"
                >
                  {name}
                </li>
              ))}
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              onClick={() => {
                setDuplicateConfirmOpen(false);
                goToSummary();
              }}
              className="btn-primary inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg"
            >
              Continue
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function duplicateFacilityMessage(names: string[]) {
  if (names.length === 0) return "Are you sure you want to continue?";
  if (names.length === 1) {
    return `This classroom already has a ${names[0]}. Are you sure you want to book another?`;
  }
  return `This classroom already has: ${names.join(", ")}. Are you sure you want to book these again?`;
}

type FacilityLinkRow = {
  facility: FacilitySummary;
  problem: string | null;
  free: number | null;
};

function FacilityGroup({
  title,
  rows,
  isBuiltIn,
  chosen,
  quantities,
  dayBusy,
  onToggle,
  onQuantity,
}: {
  title: string;
  rows: FacilityLinkRow[];
  isBuiltIn: boolean;
  chosen: Record<string, string>;
  quantities: Array<{ id: string; value: number | null; valid: boolean }>;
  dayBusy: boolean;
  onToggle: (id: string, on: boolean) => void;
  onQuantity: (id: string, value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <h5 className="font-sans text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {title}
      </h5>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rows.map(({ facility, problem, free }) => {
          const checked = facility.id in chosen;
          const disabled = Boolean(problem);
          const quantity = quantities.find((item) => item.id === facility.id);
          return (
            <li
              key={facility.id}
              className={cn(
                "rounded-lg border px-2.5 py-1.5",
                checked &&
                  isBuiltIn &&
                  "border-gold bg-amber-50 dark:border-gold/60 dark:bg-amber-950/45",
                checked && !isBuiltIn && "border-gold bg-gold/10 dark:border-gold/60",
                !checked &&
                  isBuiltIn &&
                  "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40",
                !checked &&
                  !isBuiltIn &&
                  "border-slate-200/80 bg-white dark:border-slate-700 dark:bg-slate-950/40",
                disabled && "opacity-60",
              )}
            >
              <div className="flex items-start gap-1.5">
                <input
                  id={`link-facility-${facility.id}`}
                  type="checkbox"
                  checked={checked}
                  disabled={disabled || dayBusy}
                  onChange={(event) => onToggle(facility.id, event.target.checked)}
                  className="mt-0.5 size-3.5 cursor-pointer accent-navy disabled:cursor-not-allowed"
                />
                <label
                  htmlFor={`link-facility-${facility.id}`}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <span className="block text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {facility.name}
                  </span>
                  <span className="block text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    {free === null ? "Checking…" : `${free} of ${facility.availableQuantity} free`} ·{" "}
                    {leadTimeLabel(facility.leadTimeHours)}
                  </span>
                  {problem && (
                    <span className="mt-0.5 block text-[11px] text-amber-800 dark:text-amber-200">
                      {problem}
                    </span>
                  )}
                  {!problem && isBuiltIn && (
                    <span className="mt-0.5 block text-[11px] text-amber-800 dark:text-amber-200">
                      This classroom already has {facility.name} built in.
                    </span>
                  )}
                </label>
                {checked && (
                  <label className="shrink-0 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    Qty
                    <input
                      type="number"
                      min={1}
                      max={free ?? undefined}
                      value={chosen[facility.id] ?? ""}
                      onChange={(event) => onQuantity(facility.id, event.target.value)}
                      aria-label={`${facility.name} quantity`}
                      className="mt-0.5 block h-7 w-14 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                )}
              </div>
              {checked && quantity && !quantity.valid && (
                <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
                  {free !== null ? `Enter 1 to ${free}.` : "Enter a whole number."}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ChoiceCard({
  icon: Icon,
  title,
  description,
  disabled = false,
  onClick,
}: {
  icon: typeof Link2;
  title: string;
  description: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-4 text-left shadow-sm transition-all duration-300 hover:scale-[1.01] hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100 disabled:hover:shadow-sm dark:border-slate-700/80 dark:bg-slate-900/75"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy text-gold dark:bg-slate-100 dark:text-navy">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{description}</span>
      </span>
    </button>
  );
}
