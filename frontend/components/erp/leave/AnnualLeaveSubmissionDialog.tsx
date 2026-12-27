"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  RefreshCw,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useRequestAnnualLeaveQuarterChange,
  useSubmitAnnualLeavePlan,
} from "@/hooks/use-annual-leave-submission";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  ANNUAL_SUBMISSION_STATUS_LABELS,
  formatShortIsoDate,
  groupDateRanges,
  isWorkingDayKey,
  maxConsecutiveSelectedDays,
  type AnnualLeaveQuarterBlock,
  type MyAnnualLeavePlanResponse,
} from "@/lib/annual-leave-submission";
import { colomboDateKey } from "@/lib/bookings";
import { getSriLankaHolidays, holidaysInMonth } from "@/lib/sri-lanka-holidays";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MAX_CONSECUTIVE = 10;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  plan: MyAnnualLeavePlanResponse;
  /** When set, opens in 1-time quarter reschedule mode for ONLY this quarter. */
  changeQuarter?: AnnualLeaveQuarterBlock | null;
};

export function AnnualLeaveSubmissionDialog({
  open,
  onOpenChange,
  userId,
  plan,
  changeQuarter = null,
}: Props) {
  const {
    targetYear,
    entitledDays,
    entitlementBasis,
    holidays,
    holidayNames,
    holidayKinds,
    blockedMonths = [],
    blockedDates = [],
    schedules,
    staffType,
    window,
    submission,
  } = plan;

  const isChangeMode = Boolean(changeQuarter && submission);
  const todayKey = colomboDateKey();
  const todayYear = Number(todayKey.slice(0, 4));
  const todayMonth = Number(todayKey.slice(5, 7)); // 1..12
  const minAllowedMonth =
    isChangeMode && todayYear === targetYear ? todayMonth : 1; // 1..12

  const blockedMonthSet = useMemo(
    () => new Set(blockedMonths),
    [blockedMonths],
  );
  const blockedDateSet = useMemo(() => new Set(blockedDates), [blockedDates]);

  const oldQuarterDateSet = useMemo(
    () => new Set(changeQuarter?.dates ?? []),
    [changeQuarter],
  );
  const otherQuarterDates = useMemo(() => {
    if (!isChangeMode || !submission) return [];
    return submission.dates.filter((d) => !oldQuarterDateSet.has(d));
  }, [isChangeMode, oldQuarterDateSet, submission]);
  const otherQuarterDateSet = useMemo(
    () => new Set(otherQuarterDates),
    [otherQuarterDates],
  );

  const holidaySet = useMemo(() => {
    const set = new Set(holidays);
    // Also ensure all static Sri Lanka Poya & Public holidays for targetYear are disabled
    for (let m = 1; m <= 12; m += 1) {
      for (const h of holidaysInMonth(targetYear, m)) {
        set.add(h.date);
      }
    }
    return set;
  }, [holidays, targetYear]);

  const [month, setMonth] = useState(0); // 0..11
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [step, setStep] = useState<"calendar" | "summary">("calendar");

  const monthHolidayList = useMemo(() => {
    const prefix = `${targetYear}-${String(month + 1).padStart(2, "0")}-`;
    const list: Array<{ iso: string; name: string; kind: "poya" | "public" | "company" }> = [];
    for (const iso of [...holidaySet].sort()) {
      if (!iso.startsWith(prefix)) continue;
      const sl = getSriLankaHolidays(iso);
      const name =
        holidayNames[iso] ??
        (sl.length > 0 ? sl.map((h) => h.name).join(" · ") : "Holiday");
      const kind =
        holidayKinds?.[iso] ??
        (sl[0]?.type === "poya" ? "poya" : sl[0]?.type === "public" ? "public" : "company");
      list.push({ iso, name, kind });
    }
    return list;
  }, [holidayKinds, holidayNames, holidaySet, month, targetYear]);

  const submitMutation = useSubmitAnnualLeavePlan();
  const changeMutation = useRequestAnnualLeaveQuarterChange();

  const isApproved = submission?.status === "APPROVED";
  const isClosed = !window || !window.isOpen;
  const readOnly = isChangeMode
    ? false
    : isApproved || isClosed || entitledDays <= 0;

  useEffect(() => {
    if (!open) return;
    setStep("calendar");
    if (isChangeMode && changeQuarter) {
      setSelected([...changeQuarter.dates].sort());
      setNote("");
      const startMonthIdx = Math.max(
        minAllowedMonth - 1,
        Math.min(11, changeQuarter.month - 1),
      );
      setMonth(startMonthIdx);
      return;
    }
    setSelected(submission?.dates ? [...submission.dates].sort() : []);
    setNote(submission?.note ?? "");
    if (submission?.dates?.length) {
      const firstMonth = Number(submission.dates[0].split("-")[1]) - 1;
      setMonth(Number.isFinite(firstMonth) ? Math.max(0, Math.min(11, firstMonth)) : 0);
    } else {
      const firstOpenMonth = Array.from({ length: 12 }, (_, idx) => idx).find(
        (idx) => !blockedMonthSet.has(idx + 1),
      );
      setMonth(firstOpenMonth ?? 0);
    }
  }, [blockedMonthSet, changeQuarter, isChangeMode, minAllowedMonth, open, submission]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const checkWorking = useMemo(
    () => (iso: string) => isWorkingDayKey(iso, staffType, schedules, holidaySet),
    [holidaySet, schedules, staffType],
  );

  const isDateSelectable = useMemo(
    () => (iso: string) => {
      if (!checkWorking(iso)) return false;
      const monthNum = Number(iso.slice(5, 7));
      if (blockedMonthSet.has(monthNum) || blockedDateSet.has(iso)) return false;
      if (isChangeMode) {
        if (monthNum < minAllowedMonth) return false;
        if (iso <= todayKey) return false;
        if (otherQuarterDateSet.has(iso)) return false;
      }
      return true;
    },
    [
      blockedDateSet,
      blockedMonthSet,
      checkWorking,
      isChangeMode,
      minAllowedMonth,
      otherQuarterDateSet,
      todayKey,
    ],
  );

  const effectiveTotalDates = useMemo(
    () =>
      isChangeMode
        ? [...new Set([...otherQuarterDates, ...selected])].sort()
        : selected,
    [isChangeMode, otherQuarterDates, selected],
  );

  const maxConsecutive = useMemo(
    () => maxConsecutiveSelectedDays(effectiveTotalDates, checkWorking),
    [effectiveTotalDates, checkWorking],
  );

  const unchangedQuarter = useMemo(() => {
    if (!isChangeMode || !changeQuarter) return false;
    const oldSorted = [...changeQuarter.dates].sort();
    const newSorted = [...selected].sort();
    return (
      oldSorted.length === newSorted.length &&
      oldSorted.every((d, i) => d === newSorted[i])
    );
  }, [changeQuarter, isChangeMode, selected]);

  const invalidSelectedDates = useMemo(
    () =>
      readOnly
        ? []
        : selected.filter((iso) => !isDateSelectable(iso)),
    [isDateSelectable, readOnly, selected],
  );

  const exceedsEntitlement = effectiveTotalDates.length > entitledDays;
  const exceedsConsecutive = maxConsecutive > MAX_CONSECUTIVE;
  const canContinue =
    !readOnly &&
    selected.length > 0 &&
    invalidSelectedDates.length === 0 &&
    !exceedsEntitlement &&
    !exceedsConsecutive &&
    !unchangedQuarter;

  const monthCounts = useMemo(() => {
    const counts = Array<number>(12).fill(0);
    for (const iso of selected) {
      const m = Number(iso.split("-")[1]) - 1;
      if (m >= 0 && m < 12) counts[m] += 1;
    }
    return counts;
  }, [selected]);

  const ranges = useMemo(() => groupDateRanges(selected), [selected]);

  const calendarCells = useMemo(() => {
    const first = new Date(Date.UTC(targetYear, month, 1));
    const daysInMonth = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
    // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
    const startOffset = (first.getUTCDay() + 6) % 7;
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${targetYear}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [targetYear, month]);

  const toggleDate = (iso: string) => {
    if (readOnly) return;
    // Always allow deselecting a previously selected date even if HR later blocked it
    if (selectedSet.has(iso)) {
      setSelected((prev) => prev.filter((d) => d !== iso));
      return;
    }
    if (!isDateSelectable(iso)) return;
    setSelected((prev) => [...prev, iso].sort());
  };

  const handleSubmit = async () => {
    if (!canContinue) return;
    try {
      if (isChangeMode && changeQuarter && submission) {
        await changeMutation.mutateAsync({
          id: submission.id,
          userId,
          quarterIndex: changeQuarter.quarterIndex,
          newDates: selected,
          note: note.trim() || undefined,
        });
      } else {
        await submitMutation.mutateAsync({
          userId,
          targetYear,
          dates: selected,
          note: note.trim() || undefined,
        });
      }
      onOpenChange(false);
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const remaining = entitledDays - effectiveTotalDates.length;
  const maxForThisQuarter = isChangeMode
    ? Math.max(0, entitledDays - otherQuarterDates.length)
    : entitledDays;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-slate-200/80 px-5 py-4 dark:border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900 dark:text-foreground">
                {isChangeMode ? (
                  <RefreshCw className="size-5 text-amber-600 dark:text-[#f4b700]" />
                ) : (
                  <CalendarDays className="size-5 text-[#224c94] dark:text-[#f4b700]" />
                )}
                {isChangeMode && changeQuarter
                  ? `Reschedule ${changeQuarter.label} (${targetYear})`
                  : `${targetYear} Annual Leave Submission`}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                {isChangeMode && changeQuarter
                  ? `1-time change attempt: only ${changeQuarter.label} will be updated. Previous months and HR non-leave periods are disabled.`
                  : window
                    ? `Submission deadline: ${formatShortIsoDate(window.deadline)}`
                    : "Submission window is not currently open."}
              </DialogDescription>
            </div>
            {isChangeMode ? (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                1-Time Change Only
              </span>
            ) : (
              submission && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[submission.status]}`}
                >
                  {ANNUAL_SUBMISSION_STATUS_LABELS[submission.status]}
                </span>
              )
            )}
          </div>
        </DialogHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {entitlementBasis?.summary && (
            <div className="flex items-start gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800/60 dark:bg-blue-950/35 dark:text-blue-200">
              <Info className="mt-0.5 size-4 shrink-0 text-[#224c94] dark:text-blue-300" />
              <span>
                <strong>{targetYear} Annual Leave Entitlement:</strong>{" "}
                {entitlementBasis.summary}
              </span>
            </div>
          )}

          {(blockedMonths.length > 0 || blockedDates.length > 0) && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/35 dark:text-rose-200">
              <Ban className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>
                <strong>HR Non-Leave Periods:</strong>{" "}
                {blockedMonths.length > 0 &&
                  `Blocked months: ${blockedMonths.map((m) => MONTH_NAMES[m - 1]).join(", ")}`}
                {blockedMonths.length > 0 && blockedDates.length > 0 ? " · " : ""}
                {blockedDates.length > 0 &&
                  `${blockedDates.length} blocked date${blockedDates.length === 1 ? "" : "s"}`}
                . These dates are disabled on the calendar.
              </span>
            </div>
          )}
          {submission?.status === "REJECTED" && submission.rejectionReason && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
              <p className="font-semibold">Previous submission was rejected by HR</p>
              <p className="mt-0.5">Reason: {submission.rejectionReason}</p>
              <p className="mt-1 opacity-80">Update your selected dates below and resubmit for review.</p>
            </div>
          )}

          {entitledDays <= 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                You currently have 0 annual leave days entitled for {targetYear}.
              </span>
            </div>
          )}

          {/* Entitlement & live stats bar */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <StatPill label="Entitlement" value={`${entitledDays} days`} />
            <StatPill
              label={isChangeMode ? "This Quarter" : "Selected"}
              value={
                isChangeMode
                  ? `${selected.length} / ${maxForThisQuarter} max`
                  : `${selected.length} / ${entitledDays}`
              }
              tone={exceedsEntitlement ? "danger" : selected.length > 0 ? "active" : "default"}
            />
            <StatPill
              label={isChangeMode ? "Year Total" : "Remaining"}
              value={
                isChangeMode
                  ? `${effectiveTotalDates.length} / ${entitledDays}`
                  : `${Math.max(0, remaining)} days`
              }
              tone={remaining < 0 ? "danger" : "default"}
            />
            <StatPill
              label="Longest streak"
              value={`${maxConsecutive} / ${MAX_CONSECUTIVE}`}
              tone={exceedsConsecutive ? "danger" : "default"}
            />
          </div>

          {/* Live validation warnings */}
          {(exceedsEntitlement ||
            exceedsConsecutive ||
            unchangedQuarter ||
            invalidSelectedDates.length > 0) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                {invalidSelectedDates.length > 0 && (
                  <p>
                    {invalidSelectedDates.length} selected date
                    {invalidSelectedDates.length === 1 ? " is" : "s are"} now blocked (HR non-leave period, holiday, or past date). Remove{" "}
                    {invalidSelectedDates.map((d) => formatShortIsoDate(d)).join(", ")} below to continue.
                  </p>
                )}
                {exceedsEntitlement && (
                  <p>
                    Total planned days ({effectiveTotalDates.length}) exceed your {targetYear} annual leave entitlement ({entitledDays} days).
                  </p>
                )}
                {exceedsConsecutive && (
                  <p>
                    Maximum {MAX_CONSECUTIVE} consecutive leave days allowed (longest streak is {maxConsecutive} days). Leave at least one working day gap between blocks.
                  </p>
                )}
                {unchangedQuarter && (
                  <p>
                    Select at least one different date for this quarter before submitting your 1-time change request.
                  </p>
                )}
              </div>
            </div>
          )}

          {step === "calendar" ? (
            <div className="space-y-4">
              {/* Quick month selector pills */}
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {MONTH_SHORT.map((label, idx) => {
                  const monthNum = idx + 1;
                  const active = month === idx;
                  const count = monthCounts[idx];
                  const isHrBlockedMonth = blockedMonthSet.has(monthNum);
                  const isPastMonth = isChangeMode && monthNum < minAllowedMonth;
                  const monthDisabled = isPastMonth;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={monthDisabled}
                      onClick={() => !monthDisabled && setMonth(idx)}
                      title={
                        isPastMonth
                          ? "Previous month — disabled for quarter change"
                          : isHrBlockedMonth
                            ? "HR Non-Leave Month (blocked)"
                            : undefined
                      }
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        monthDisabled
                          ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600"
                          : active
                            ? "cursor-pointer border-[#071b3c] bg-[#071b3c] text-white dark:border-[#f4b700] dark:bg-[#f4b700] dark:text-[#071b3c]"
                            : isHrBlockedMonth
                              ? "cursor-pointer border-rose-200 bg-rose-50/80 text-rose-700 hover:bg-rose-100/70 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                              : "cursor-pointer border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-muted/60"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {isHrBlockedMonth && <Ban className="size-3 shrink-0" />}
                        {isPastMonth && <Lock className="size-3 shrink-0" />}
                        {label}
                      </span>
                      {count > 0 && (
                        <span
                          className={`ml-1 rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                            active
                              ? "bg-[#f4b700] text-[#071b3c] dark:bg-[#071b3c] dark:text-white"
                              : "bg-blue-100 text-[#224c94] dark:bg-blue-900/50 dark:text-blue-200"
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Calendar card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 sm:p-4 dark:border-border dark:bg-card/80">
                <div className="mb-3 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setMonth((m) => Math.max(minAllowedMonth - 1, m - 1))
                    }
                    disabled={month <= minAllowedMonth - 1}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-border dark:text-slate-300 dark:hover:bg-muted cursor-pointer"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <p className="text-sm font-bold text-slate-900 dark:text-foreground">
                    {MONTH_NAMES[month]} {targetYear}
                    {blockedMonthSet.has(month + 1) && (
                      <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        Non-Leave Month
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMonth((m) => Math.min(11, m + 1))}
                    disabled={month === 11}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-border dark:text-slate-300 dark:hover:bg-muted cursor-pointer"
                    aria-label="Next month"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>

                {/* Weekday headers */}
                <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 dark:text-muted-foreground">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="py-1">
                      {day}
                    </div>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="h-10 sm:h-11" />;
                    }
                    const isHoliday = holidaySet.has(cell.iso);
                    const isHrBlocked =
                      blockedMonthSet.has(month + 1) || blockedDateSet.has(cell.iso);
                    const isPastDate = isChangeMode && cell.iso <= todayKey;
                    const isOtherQuarter =
                      isChangeMode && otherQuarterDateSet.has(cell.iso);
                    const slList = getSriLankaHolidays(cell.iso);
                    const kind = isHoliday
                      ? holidayKinds?.[cell.iso] ??
                        (slList[0]?.type === "poya"
                          ? "poya"
                          : slList[0]?.type === "public"
                            ? "public"
                            : "company")
                      : null;
                    const working = checkWorking(cell.iso);
                    const selectable = isDateSelectable(cell.iso);
                    const isSelected = selectedSet.has(cell.iso);
                    const holidayLabel = isOtherQuarter
                      ? "Locked — another planned annual leave quarter"
                      : isHrBlocked
                        ? "HR Non-Leave Period (disabled)"
                        : isPastDate
                          ? "Past date (disabled)"
                          : holidayNames[cell.iso] ??
                            (slList.length > 0
                              ? slList.map((h) => h.name).join(" · ")
                              : isHoliday
                                ? "Public / Company Holiday"
                                : "Weekly Off Day");

                    const disabledCls = isOtherQuarter
                      ? "cursor-not-allowed border border-indigo-300 bg-indigo-100 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
                      : isHrBlocked
                        ? "cursor-not-allowed border border-rose-200/90 border-l-[3px] border-l-rose-500 bg-rose-100/80 text-rose-700 line-through dark:border-rose-800/70 dark:border-l-rose-400 dark:bg-rose-950/50 dark:text-rose-300"
                        : isPastDate
                          ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600"
                          : kind === "company"
                            ? "cursor-not-allowed border border-violet-200/90 border-l-[3px] border-l-violet-500 bg-violet-100 text-violet-900 dark:border-violet-800/70 dark:border-l-violet-400 dark:bg-violet-950/55 dark:text-violet-200"
                            : isHoliday
                              ? "cursor-not-allowed border border-amber-200/90 border-l-[3px] border-l-amber-500 bg-amber-100 text-amber-900 dark:border-amber-800/70 dark:border-l-amber-400 dark:bg-amber-950/55 dark:text-amber-200"
                              : "cursor-not-allowed border border-slate-200/90 border-l-[3px] border-l-slate-400 bg-slate-200/70 text-slate-500 dark:border-slate-700/70 dark:border-l-slate-500 dark:bg-slate-800/60 dark:text-slate-400";

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={!selectable || readOnly}
                        onClick={() => toggleDate(cell.iso)}
                        title={
                          !selectable
                            ? holidayLabel
                            : isSelected
                              ? "Click to remove"
                              : "Click to select"
                        }
                        className={`relative flex h-10 sm:h-11 flex-col items-center justify-center rounded-xl text-xs font-medium transition-all ${
                          !selectable || !working
                            ? disabledCls
                            : isSelected
                              ? "cursor-pointer bg-[#071b3c] text-white shadow-sm ring-2 ring-[#f4b700] hover:bg-[#224c94] dark:bg-[#f4b700] dark:text-[#071b3c] dark:ring-[#f4b700]/60"
                              : readOnly
                                ? "cursor-default bg-white text-slate-700 dark:bg-card dark:text-slate-200"
                                : "cursor-pointer border border-slate-200/80 bg-white text-slate-800 hover:border-[#224c94] hover:bg-blue-50/70 dark:border-border dark:bg-card dark:text-slate-100 dark:hover:border-[#f4b700] dark:hover:bg-muted/60"
                        }`}
                      >
                        <span>{cell.day}</span>
                        {isHoliday && !isHrBlocked && (
                          <span
                            className={`mt-0.5 size-1.5 rounded-full ${
                              kind === "company"
                                ? "bg-violet-500 dark:bg-violet-400"
                                : "bg-amber-500 dark:bg-amber-400"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Holidays in active month */}
                {monthHolidayList.length > 0 && (
                  <div className="mt-3 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 dark:border-border dark:bg-muted/30">
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-muted-foreground">
                      Holidays in {MONTH_NAMES[month]} {targetYear}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {monthHolidayList.map((h) => (
                        <span
                          key={h.iso}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            h.kind === "company"
                              ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300"
                              : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                          }`}
                        >
                          <span className="font-semibold">
                            {Number(h.iso.slice(8, 10))} {MONTH_SHORT[month]}
                          </span>
                          <span>· {h.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Legend */}
                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-border dark:text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded bg-[#071b3c] ring-1 ring-[#f4b700] dark:bg-[#f4b700]" />
                      Selected
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded border border-amber-300 border-l-[3px] border-l-amber-500 bg-amber-100 dark:border-amber-700 dark:border-l-amber-400 dark:bg-amber-950/60" />
                      Public / Poya holiday
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded border border-violet-300 border-l-[3px] border-l-violet-500 bg-violet-100 dark:border-violet-700 dark:border-l-violet-400 dark:bg-violet-950/60" />
                      Company holiday
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded border border-slate-300 border-l-[3px] border-l-slate-400 bg-slate-200/80 dark:border-slate-700 dark:border-l-slate-500 dark:bg-slate-800/70" />
                      Weekly off
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded border border-rose-300 border-l-[3px] border-l-rose-500 bg-rose-100 dark:border-rose-700 dark:border-l-rose-400 dark:bg-rose-950/60" />
                      HR non-leave period
                    </span>
                    {isChangeMode && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-3 rounded border border-indigo-300 bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60" />
                        Other planned quarters (locked)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] opacity-80">
                    Off-days and holidays before, between, and after selected days count toward the 10-day streak, but are not deducted from your annual leave entitlement.
                  </p>
                </div>
              </div>

              {/* Optional note */}
              {!readOnly && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Optional note for HR
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={500}
                    placeholder="e.g., Family travel in April, backup handover arranged"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#224c94] focus:outline-none dark:border-border dark:bg-background dark:text-foreground"
                  />
                </div>
              )}

              {/* Selected chips quick preview */}
              {selected.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Selected dates ({selected.length})
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setSelected([])}
                        className="text-xs text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.map((iso) => (
                      <span
                        key={iso}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs text-slate-700 dark:border-border dark:bg-card dark:text-slate-200"
                      >
                        {formatShortIsoDate(iso)}
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => toggleDate(iso)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Remove ${iso}`}
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Step 2: Summary before submit */
            <div className="space-y-4">
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                <div className="flex items-center gap-2 text-sm font-bold text-[#071b3c] dark:text-blue-100">
                  <CheckCircle2 className="size-4 text-[#224c94] dark:text-[#f4b700]" />
                  {isChangeMode && changeQuarter
                    ? `Review 1-Time Change for ${changeQuarter.label} (${targetYear})`
                    : `Review your ${targetYear} Annual Leave Summary`}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {isChangeMode
                    ? "This uses your single annual leave change attempt for the year. Once HR approves, your Overview calendar and attendance records will update automatically."
                    : "Confirm your selected dates before submitting to HR for approval."}
                </p>
              </div>

              {isChangeMode && changeQuarter && (
                <div className="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-3.5 dark:border-rose-800/60 dark:bg-rose-950/25">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                    Old {changeQuarter.label} Dates (will be removed after approval)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {changeQuarter.dates.map((iso) => (
                      <span
                        key={iso}
                        className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 text-xs text-rose-700 line-through dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
                      >
                        {formatShortIsoDate(iso)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3 dark:border-border dark:bg-card">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-muted-foreground">
                  {isChangeMode
                    ? `New Replacement Dates (${ranges.length} block${ranges.length === 1 ? "" : "s"})`
                    : `Selected Date Blocks (${ranges.length})`}
                </p>
                <div className="divide-y divide-slate-100 dark:divide-border">
                  {ranges.map((r) => (
                    <div
                      key={`${r.start}-${r.end}`}
                      className="flex items-center justify-between py-2 text-sm"
                    >
                      <span className="font-medium text-slate-800 dark:text-foreground">
                        {r.start === r.end
                          ? formatShortIsoDate(r.start)
                          : `${formatShortIsoDate(r.start)} – ${formatShortIsoDate(r.end)}`}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60">
                        {r.count} day{r.count === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))}
                </div>

                {note.trim() && (
                  <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-border dark:text-slate-300">
                    <span className="font-semibold">Note:</span> {note.trim()}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-sm font-semibold text-slate-900 dark:border-border dark:text-foreground">
                  <span>Total {targetYear} annual leave days</span>
                  <span>
                    {effectiveTotalDates.length} of {entitledDays} entitled days (
                    {Math.max(0, remaining)} remaining)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-border">
          {step === "summary" ? (
            <>
              <button
                type="button"
                onClick={() => setStep("calendar")}
                className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium cursor-pointer"
              >
                <ArrowLeft className="size-4" />
                Back to calendar
              </button>
              <WriteButton
                type="button"
                onClick={handleSubmit}
                pending={submitMutation.isPending || changeMutation.isPending}
                disabled={!canContinue}
                className="btn-primary inline-flex h-9 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium shadow-md"
              >
                {isChangeMode
                  ? "Submit 1-Time Change for HR Approval"
                  : submission?.status === "REJECTED"
                    ? "Confirm & Resubmit"
                    : "Confirm & Submit"}
              </WriteButton>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="btn-outline inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-medium cursor-pointer"
              >
                Close
              </button>
              {!readOnly && (
                <button
                  type="button"
                  disabled={!canContinue}
                  onClick={() => setStep("summary")}
                  className="btn-primary inline-flex h-9 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium shadow-md disabled:opacity-50 cursor-pointer"
                >
                  Review summary ({selected.length})
                </button>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StatPill({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "active" | "danger";
}) {
  const toneCls =
    tone === "danger"
      ? "border-rose-200 bg-rose-50/80 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
      : tone === "active"
        ? "border-blue-200 bg-blue-50/80 text-[#071b3c] dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200"
        : "border-slate-200/80 bg-slate-50/80 text-slate-900 dark:border-border dark:bg-muted/40 dark:text-foreground";
  return (
    <div className={`rounded-xl border px-3 py-2 ${toneCls}`}>
      <p className="text-[11px] font-medium opacity-75">{label}</p>
      <p className="mt-0.5 text-sm font-bold">{value}</p>
    </div>
  );
}
