"use client";

import { CalendarCheck2, Info, Paperclip, UploadCloud, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { LeaveBalanceStrip } from "@/components/erp/leave/LeaveBalanceStrip";
import { useMyAnnualLeavePlan } from "@/hooks/use-annual-leave-submission";
import { useApplyLeave, useMyLeaveBalances, useMyLeaveRequests } from "@/hooks/use-leave";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useManagedHolidays } from "@/hooks/use-managed-holidays";
import {
  formatShortIsoDate,
  type AnnualLeaveQuarterBlock,
} from "@/lib/annual-leave-submission";
import { isHolidayVisibleForStaff } from "@/lib/managed-holidays";
import { useSettings } from "@/hooks/use-settings";
import { assertTicketAttachmentFile, TICKET_ATTACHMENT_ACCEPT } from "@/lib/files";
import {
  addHoursToHhMm,
  CASUAL_DURATION_LABELS,
  CASUAL_DURATION_OPTIONS,
  HALF_DAY_PERIOD_LABELS,
  halfDayTimeWindow,
  HOURS_PER_DAY,
  isoDate,
  LEAVE_TYPE_LABELS,
  leaveTypeOptions,
  remainingOf,
  resolveShiftWindow,
  SHORT_LEAVE_HOURS,
  shortLeaveStartOptions,
  summarizeLeaveDateRange,
  validateLeaveDraft,
  type CasualDurationOption,
  type HalfDayPeriod,
  type LeaveShiftHours,
  type LeaveType,
  type ShortLeaveDuration,
} from "@/lib/leave";
import { cvFileToDataUrl } from "@/lib/profile";
import type { Gender, MaritalStatus, WorkSchedule } from "@/lib/users";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

export function ApplyLeaveForm({
  userId,
  gender,
  maritalStatus,
  schedules,
  shift,
  initialType,
  initialAnnualQuarter,
  initialAnnualYear,
  onSuccess,
}: {
  userId: string;
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
  schedules?: WorkSchedule[];
  shift?: LeaveShiftHours | null;
  initialType?: LeaveType;
  initialAnnualQuarter?: number | null;
  initialAnnualYear?: number | null;
  onSuccess?: () => void;
}) {
  const [type, setType] = useState<LeaveType>(
    initialType ?? (initialAnnualQuarter ? "ANNUAL" : "CASUAL"),
  );
  const [selectedQuarterIdx, setSelectedQuarterIdx] = useState<number | null>(
    initialAnnualQuarter ?? null,
  );
  const [casualDuration, setCasualDuration] = useState<CasualDurationOption>("FULL_DAY");
  const [halfDayPeriod, setHalfDayPeriod] = useState<HalfDayPeriod>("MORNING");
  const [startDate, setStartDate] = useState(isoDate());
  const [endDate, setEndDate] = useState(isoDate());
  const [startTime, setStartTime] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);

  const currentYear = new Date().getFullYear();
  const parsedStartYear = Number(startDate.slice(0, 4));
  const year =
    type === "ANNUAL" && initialAnnualYear && selectedQuarterIdx === initialAnnualQuarter
      ? initialAnnualYear
      : Number.isFinite(parsedStartYear) && parsedStartYear >= 2024
        ? parsedStartYear
        : (initialAnnualYear ?? currentYear);

  const balancesQuery = useMyLeaveBalances(userId, year);
  const requestsQuery = useMyLeaveRequests(userId);
  const annualPlanQuery = useMyAnnualLeavePlan(userId, year);
  const apply = useApplyLeave(userId);
  const settingsQuery = useSettings();
  const actor = useDashboardActor();
  const minHolidayYear = Math.min(currentYear, year);
  const maxHolidayYear = Math.max(currentYear + 1, year + 1);
  const managedHolidaysQuery = useManagedHolidays({
    from: `${minHolidayYear}-01-01`,
    to: `${maxHolidayYear}-12-31`,
  });
  const managedHolidayKeys = useMemo(
    () =>
      new Set(
        (managedHolidaysQuery.data ?? [])
          .filter(
            (h) =>
              h.type !== "EVENT" && isHolidayVisibleForStaff(h, actor.user),
          )
          .map((h) => h.date.slice(0, 10)),
      ),
    [actor.user, managedHolidaysQuery.data],
  );

  const casualRemaining = balancesQuery.data
    ? remainingOf(balancesQuery.data.balances, "CASUAL")
    : 1;
  const compOffRemaining = balancesQuery.data
    ? (balancesQuery.data.compOff.remaining ?? remainingOf(balancesQuery.data.balances, "COMP_OFF"))
    : 0;
  const options = useMemo(
    () =>
      leaveTypeOptions({
        gender,
        maritalStatus,
        casualRemaining,
        compOffRemaining,
      }),
    [casualRemaining, compOffRemaining, gender, maritalStatus],
  );
  const visible = options.filter((row) => !row.hidden);

  const availableAnnualQuarters = useMemo<AnnualLeaveQuarterBlock[]>(() => {
    if (annualPlanQuery.data?.submission?.status !== "APPROVED") return [];
    return (annualPlanQuery.data.quarters ?? []).filter(
      (q) =>
        q.status !== "COMPLETED" &&
        q.status !== "CONFIRMED" &&
        q.status !== "CHANGE_PENDING",
    );
  }, [annualPlanQuery.data]);

  const approvedAnnualPlanDates = useMemo(() => {
    if (annualPlanQuery.data?.submission?.status !== "APPROVED") return undefined;
    return new Set(annualPlanQuery.data.submission.dates ?? []);
  }, [annualPlanQuery.data]);

  const pendingReplacementOldDates = useMemo(() => {
    const pc = annualPlanQuery.data?.submission?.pendingChange;
    if (pc?.status !== "PENDING") return undefined;
    return new Set(pc.oldDates ?? []);
  }, [annualPlanQuery.data]);

  const blockedAnnualDateSet = useMemo(
    () => new Set(annualPlanQuery.data?.blockedDates ?? []),
    [annualPlanQuery.data?.blockedDates],
  );

  const applyPlannedQuarter = (quarter: AnnualLeaveQuarterBlock) => {
    setSelectedQuarterIdx(quarter.quarterIndex);
    setStartDate(quarter.startDate);
    setEndDate(quarter.endDate);
    if (!reason.trim() || reason.startsWith("Planned Annual Leave")) {
      setReason(`Planned Annual Leave — ${quarter.label}`);
    }
  };

  useEffect(() => {
    if (!initialAnnualQuarter || availableAnnualQuarters.length === 0) return;
    const match = availableAnnualQuarters.find(
      (q) => q.quarterIndex === initialAnnualQuarter,
    );
    if (match) {
      setType("ANNUAL");
      setSelectedQuarterIdx(match.quarterIndex);
      setStartDate(match.startDate);
      setEndDate(match.endDate);
      setReason((prev) =>
        prev.trim() ? prev : `Planned Annual Leave — ${match.label}`,
      );
    }
  }, [availableAnnualQuarters, initialAnnualQuarter]);

  const shiftWindow = useMemo(() => resolveShiftWindow(shift), [shift]);

  const shortLeaveDuration: ShortLeaveDuration | null =
    type === "CASUAL" &&
    (casualDuration === "MIN_30" || casualDuration === "HOUR_1" || casualDuration === "HOUR_1_5")
      ? casualDuration
      : null;
  const isHalfDay = type === "CASUAL" && casualDuration === "HALF_DAY";
  const isShort = Boolean(shortLeaveDuration);
  const singleDay = isShort || isHalfDay;

  const shortHours = shortLeaveDuration ? SHORT_LEAVE_HOURS[shortLeaveDuration] : 0;
  const startTimeOptions = useMemo(
    () => (isShort ? shortLeaveStartOptions(shortHours, shift) : []),
    [isShort, shortHours, shift],
  );

  const endTime = useMemo(() => {
    if (isHalfDay) {
      return halfDayTimeWindow(halfDayPeriod, shift).endTime;
    }
    if (isShort && startTime) {
      return addHoursToHhMm(startTime, shortHours) ?? "";
    }
    return "";
  }, [halfDayPeriod, isHalfDay, isShort, shift, shortHours, startTime]);

  useEffect(() => {
    const current = options.find((row) => row.type === type);
    if (current && !current.hidden && !current.disabled) return;
    const first = options.find((row) => !row.hidden && !row.disabled);
    if (first) setType(first.type);
  }, [options, type]);

  useEffect(() => {
    if (singleDay) setEndDate(startDate);
  }, [singleDay, startDate]);

  // Keep short-leave start inside the allowed options when duration/shift changes.
  useEffect(() => {
    if (!isShort) return;
    if (startTimeOptions.length === 0) {
      setStartTime("");
      return;
    }
    if (!startTimeOptions.includes(startTime)) {
      setStartTime(startTimeOptions[0]!);
    }
  }, [isShort, startTime, startTimeOptions]);

  // Half day Morning/Afternoon sets fixed start from the shift window.
  useEffect(() => {
    if (!isHalfDay) return;
    setStartTime(halfDayTimeWindow(halfDayPeriod, shift).startTime);
  }, [halfDayPeriod, isHalfDay, shift]);

  const errors = useMemo(
    () =>
      validateLeaveDraft({
        type,
        startDate,
        endDate: singleDay ? startDate : endDate,
        reason,
        isHalfDay,
        shortLeaveDuration,
        halfDayPeriod: isHalfDay ? halfDayPeriod : null,
        startTime: isShort || isHalfDay ? startTime : null,
        endTime: isShort || isHalfDay ? endTime : null,
        shift,
        existing: requestsQuery.data ?? [],
        schedules,
        managedHolidayKeys,
        balances: balancesQuery.data?.balances,
        compOffRemaining,
        approvedAnnualPlanDates,
        pendingReplacementOldDates,
        blockedAnnualMonths: annualPlanQuery.data?.blockedMonths ?? [],
        blockedAnnualDates: blockedAnnualDateSet,
      }),
    [
      annualPlanQuery.data?.blockedMonths,
      approvedAnnualPlanDates,
      balancesQuery.data?.balances,
      blockedAnnualDateSet,
      compOffRemaining,
      endDate,
      endTime,
      halfDayPeriod,
      isHalfDay,
      isShort,
      managedHolidayKeys,
      pendingReplacementOldDates,
      reason,
      requestsQuery.data,
      schedules,
      shift,
      shortLeaveDuration,
      singleDay,
      startDate,
      startTime,
      type,
    ],
  );

  const selectedHint = options.find((row) => row.type === type)?.hint;
  const canSubmit = errors.length === 0 && !apply.isPending && Boolean(userId);
  const dateSummary = useMemo(
    () =>
      summarizeLeaveDateRange({
        type,
        startDate,
        endDate: singleDay ? startDate : endDate,
        isHalfDay,
        shortLeaveDuration,
        schedules,
        managedHolidayKeys,
      }),
    [
      endDate,
      isHalfDay,
      managedHolidayKeys,
      schedules,
      shortLeaveDuration,
      singleDay,
      startDate,
      type,
    ],
  );

  const submit = async () => {
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }

    let attachmentUrl: string | undefined;
    if (file) {
      const maxMb = Math.max(
        settingsQuery.data?.maxPhotoSizeMB ?? 2,
        settingsQuery.data?.maxDocumentSizeMB ?? 5,
      );
      try {
        assertTicketAttachmentFile(file, maxMb);
        attachmentUrl = await cvFileToDataUrl(file);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not attach file");
        return;
      }
    }

    try {
      await apply.mutateAsync({
        userId,
        type,
        startDate,
        endDate: singleDay ? startDate : endDate,
        shortLeaveDuration: shortLeaveDuration ?? undefined,
        isHalfDay: isHalfDay || undefined,
        halfDayPeriod: isHalfDay ? halfDayPeriod : undefined,
        startTime: isShort || isHalfDay ? startTime : undefined,
        endTime: isShort || isHalfDay ? endTime : undefined,
        reason: reason.trim(),
        attachmentUrl,
      });
      setReason("");
      setFile(null);
      setCasualDuration("FULL_DAY");
      onSuccess?.();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <div className="space-y-5">
      <LeaveBalanceStrip data={balancesQuery.data} loading={balancesQuery.isLoading} />

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block space-y-1.5 md:col-span-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Leave type</span>
          <select
            value={type}
            onChange={(event) => {
              const next = event.target.value as LeaveType;
              setType(next);
              if (next !== "CASUAL") setCasualDuration("FULL_DAY");
            }}
            className={field}
          >
            {visible.map((row) => (
              <option key={row.type} value={row.type} disabled={row.disabled}>
                {LEAVE_TYPE_LABELS[row.type]}
                {row.disabled && row.hint ? ` — ${row.hint}` : ""}
              </option>
            ))}
          </select>
          {selectedHint && options.find((row) => row.type === type)?.disabled && (
            <p className="font-sans text-xs text-amber-700 dark:text-amber-400">{selectedHint}</p>
          )}
        </label>

        {type === "ANNUAL" && availableAnnualQuarters.length > 0 && (
          <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 md:col-span-2 dark:border-emerald-800/60 dark:bg-emerald-950/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <CalendarCheck2 className="size-4 shrink-0" />
                Select from your approved {year} Annual Leave Quarters
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Working days calculated from your allocated shift
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {availableAnnualQuarters.map((q) => {
                const active = selectedQuarterIdx === q.quarterIndex;
                return (
                  <button
                    key={q.quarterIndex}
                    type="button"
                    onClick={() => applyPlannedQuarter(q)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                      active
                        ? "border-[#071b3c] bg-[#071b3c] text-white shadow-xs dark:border-[#f4b700] dark:bg-[#f4b700] dark:text-[#071b3c]"
                        : "border-emerald-200 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-emerald-800/70 dark:bg-slate-900 dark:text-slate-100",
                    )}
                  >
                    <p className="text-xs font-bold">{q.label}</p>
                    <p
                      className={cn(
                        "mt-0.5 text-[11px]",
                        active
                          ? "text-white/85 dark:text-[#071b3c]/80"
                          : "text-slate-600 dark:text-slate-300",
                      )}
                    >
                      {formatShortIsoDate(q.startDate)} – {formatShortIsoDate(q.endDate)} ·{" "}
                      <strong>{q.workingDays} working day{q.workingDays === 1 ? "" : "s"}</strong>
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {type === "CASUAL" && (
          <div className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Duration</span>
            <div className="flex flex-wrap gap-2">
              {CASUAL_DURATION_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCasualDuration(option)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]",
                    casualDuration === option
                      ? "border-gold bg-navy text-navy-foreground"
                      : "border-slate-200 bg-white text-slate-700 dark:border-border dark:bg-card dark:text-slate-300",
                  )}
                >
                  {CASUAL_DURATION_LABELS[option]}
                </button>
              ))}
            </div>
            <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
              Shift {shiftWindow.startTime}–{shiftWindow.endTime} · lunch {shiftWindow.breakTime} ·
              full day {HOURS_PER_DAY}h · half day 4.5h
            </p>
          </div>
        )}

        {isHalfDay && (
          <div className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Half day period
            </span>
            <div className="flex flex-wrap gap-2">
              {(["MORNING", "AFTERNOON"] as HalfDayPeriod[]).map((period) => {
                const slot = halfDayTimeWindow(period, shift);
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setHalfDayPeriod(period)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]",
                      halfDayPeriod === period
                        ? "border-gold bg-navy text-navy-foreground"
                        : "border-slate-200 bg-white text-slate-700 dark:border-border dark:bg-card dark:text-slate-300",
                    )}
                  >
                    {HALF_DAY_PERIOD_LABELS[period]} ({slot.startTime}–{slot.endTime})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {singleDay ? "Date" : "Start date"}
          </span>
          <DatePicker
            value={startDate}
            onChange={(val) => {
              setSelectedQuarterIdx(null);
              setStartDate(val);
            }}
            className={field}
          />
        </label>
        {!singleDay && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</span>
            <DatePicker
              value={endDate}
              min={startDate}
              onChange={(val) => {
                setSelectedQuarterIdx(null);
                setEndDate(val);
              }}
              className={field}
            />
          </label>
        )}

        {(isShort || isHalfDay) && (
          <>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Start time
              </span>
              {isHalfDay ? (
                <input type="text" value={startTime} readOnly className={cn(field, "bg-muted/60")} />
              ) : (
                <select
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  className={field}
                >
                  {startTimeOptions.length === 0 ? (
                    <option value="">No valid start times</option>
                  ) : (
                    startTimeOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))
                  )}
                </select>
              )}
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                End time
              </span>
              <input type="text" value={endTime} readOnly className={cn(field, "bg-muted/60")} />
            </label>
          </>
        )}

        {dateSummary && (
          <div
            className={cn(
              "flex gap-2.5 rounded-xl border px-3.5 py-3 md:col-span-2",
              dateSummary.billedDays <= 0 && !isShort
                ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
                : "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-100",
            )}
          >
            <Info className="mt-0.5 size-4 shrink-0 opacity-80" aria-hidden />
            <div className="min-w-0 space-y-0.5 font-sans text-xs leading-relaxed sm:text-sm">
              <p className="font-medium">{dateSummary.deductionLabel}</p>
              {dateSummary.nonWorkingDays > 0 && (
                <p className="opacity-90">
                  Includes {dateSummary.nonWorkingDays} non-working day
                  {dateSummary.nonWorkingDays === 1 ? "" : "s"}
                </p>
              )}
              {dateSummary.billedDays <= 0 && !isShort && (
                <p className="opacity-90">Choose dates that include at least one working day.</p>
              )}
            </div>
          </div>
        )}

        <label className="block space-y-1.5 md:col-span-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Reason</span>
          <textarea
            rows={4}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why do you need this leave?"
            className="w-full rounded-lg border border-input bg-card p-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
        </label>

        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDrag(false);
            const next = event.dataTransfer.files[0];
            if (next) setFile(next);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-colors md:col-span-2",
            drag ? "border-steel bg-accent" : "hover:bg-muted/60",
          )}
        >
          <UploadCloud className="size-6 text-steel dark:text-primary" />
          <span className="text-sm font-medium">Optional attachment</span>
          <span className="text-[11px] text-muted-foreground">JPG, PNG, WEBP, or PDF</span>
          <input
            type="file"
            accept={TICKET_ATTACHMENT_ACCEPT}
            className="hidden"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        {file && (
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs md:col-span-2">
            <Paperclip className="size-3" />
            {file.name}
            <button type="button" onClick={() => setFile(null)} className="ml-1 hover:text-rose-600">
              <X className="size-3" />
            </button>
          </span>
        )}
      </div>

      {errors.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/40">
          <p className="font-sans text-xs font-medium text-amber-800 dark:text-amber-300">
            Please fix before submitting
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 font-sans text-xs text-amber-700 dark:text-amber-400">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end">
        <WriteButton
          type="button"
          pending={apply.isPending}
          disabled={!canSubmit}
          onClick={() => submit()}
          className="btn-primary h-10 rounded-lg px-5 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
        >
          {apply.isPending ? "Submitting…" : "Submit leave request"}
        </WriteButton>
      </div>
    </div>
  );
}
