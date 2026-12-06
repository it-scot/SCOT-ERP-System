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
import { ApiError } from "@/lib/api";
import {
  MAX_OCCURRENCES,
  facilityConflict,
  facilityUnitsTaken,
  fetchBookingsOnDate,
  formatDateHeading,
  formatMinutes,
  intervalOnDate,
  leadTimeProblem,
  occurrenceDates,
  type BookingRecord,
  type FacilitySummary,
  type RecurrenceRule,
} from "@/lib/bookings";

/** Books one facility for a time picked on the Facilities schedule. */
export function FacilityBookingDialog({
  open,
  date,
  selection,
  facilities,
  dayBookings,
  userId,
  onClose,
  onClear,
}: {
  open: boolean;
  date: string;
  selection: TimeSelection;
  facilities: FacilitySummary[];
  dayBookings: BookingRecord[];
  userId: string | null;
  onClose: () => void;
  onClear: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[min(36rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
        <FacilityBookingForm
          date={date}
          selection={selection}
          facilities={facilities}
          dayBookings={dayBookings}
          userId={userId}
          onClose={onClose}
          onClear={onClear}
        />
      </DialogContent>
    </Dialog>
  );
}

function FacilityBookingForm({
  date,
  selection,
  facilities,
  dayBookings,
  userId,
  onClose,
  onClear,
}: {
  date: string;
  selection: TimeSelection;
  facilities: FacilitySummary[];
  dayBookings: BookingRecord[];
  userId: string | null;
  onClose: () => void;
  onClear: () => void;
}) {
  const create = useCreateBooking();
  const [reason, setReason] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [rule, setRule] = useState<RecurrenceRule>("WEEKLY");
  const [countText, setCountText] = useState("4");
  const [step, setStep] = useState<BookingWizardStepId>("details");

  const facility = facilities.find((item) => item.id === selection.rowIds[0]);
  const count = Number(countText);
  const countValid = Number.isInteger(count) && count >= 2 && count <= MAX_OCCURRENCES;
  const dates = recurring && countValid ? occurrenceDates(date, rule, count) : [date];
  const extraDates = dates.slice(1);

  const extraQueries = useQueries({
    queries: extraDates.map((day) => ({
      queryKey: bookingKeys.day(day, "FACILITY"),
      queryFn: () => fetchBookingsOnDate(day, "FACILITY"),
    })),
  });
  const extraLoading = extraQueries.some((query) => query.isLoading || query.isFetching);
  const extraError = extraQueries.some((query) => query.isError);

  const interval = intervalOnDate(date, selection.startMin, selection.endMin);
  const leadProblem = leadTimeProblem(interval.start, facility?.leadTimeHours ?? 0);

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
  const conflicts = facility
    ? facilityConflict({
        facility,
        date,
        startMin: selection.startMin,
        endMin: selection.endMin,
        occurrences,
      })
    : [];

  const blocked =
    !userId ||
    !facility ||
    Boolean(leadProblem) ||
    conflicts.length > 0 ||
    extraLoading ||
    extraError ||
    (recurring && !countValid);

  const freeNow = facility
    ? Math.max(
        0,
        facility.availableQuantity -
          facilityUnitsTaken(dayBookings, facility.id, date, selection.startMin, selection.endMin),
      )
    : 0;

  const book = async () => {
    if (!userId || !facility || blocked) return;
    try {
      const result = await create.mutateAsync({
        userId,
        type: "FACILITY",
        facilityTypeId: facility.id,
        startDateTime: interval.start.toISOString(),
        endDateTime: interval.end.toISOString(),
        reason: reason.trim() || undefined,
        isRecurring: recurring,
        ...(recurring ? { recurrenceRule: rule, occurrenceCount: count } : {}),
      });
      toast.success(
        result.bookings.length === 1
          ? "Booking confirmed"
          : `${result.bookings.length} bookings confirmed`,
      );
      onClear();
      onClose();
    } catch (error) {
      const message =
        error instanceof ApiError || error instanceof Error ? error.message : "Could not book";
      toast.error(message);
    }
  };

  const timeLabel = `${formatDateHeading(date)} · ${formatMinutes(selection.startMin)} – ${formatMinutes(selection.endMin)}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b border-slate-200/80 bg-background px-6 pb-3 pt-6 pr-12 dark:border-slate-700 dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Book facility
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            {facility?.name ?? "Facility"} · {formatMinutes(selection.startMin)} –{" "}
            {formatMinutes(selection.endMin)}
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
            title="Confirm facility booking"
            description="Check the details below, then confirm to create the booking."
            pending={create.isPending}
            onBack={() => setStep("details")}
            onConfirm={() => {
              void book().catch(() => {
                toast.error("Could not create the booking");
              });
            }}
            rows={[
              { label: "Booking", value: facility?.name ?? "Facility" },
              { label: "Date / time", value: timeLabel },
              { label: "Quantity", value: "1 unit" },
              {
                label: "Availability",
                value: facility
                  ? `${freeNow} of ${facility.availableQuantity} free at this time`
                  : "—",
              },
              { label: "Reason / note", value: reason.trim() || "—" },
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
            className="space-y-3"
          >
            <RepeatFields
              recurring={recurring}
              rule={rule}
              countText={countText}
              countValid={countValid}
              onRecurring={setRecurring}
              onRule={setRule}
              onCountText={setCountText}
            />

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason (optional)
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Optional note"
                className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-steel dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>

            {extraError && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                Later dates could not be checked. Fix the connection and try again before booking a
                series.
              </p>
            )}
            {facility && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {freeNow} of {facility.availableQuantity} free at this time.
              </p>
            )}
            {conflicts.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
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
