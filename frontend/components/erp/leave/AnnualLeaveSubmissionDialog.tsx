"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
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
import { useSubmitAnnualLeavePlan } from "@/hooks/use-annual-leave-submission";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  ANNUAL_SUBMISSION_STATUS_LABELS,
  formatShortIsoDate,
  groupDateRanges,
  isWorkingDayKey,
  maxConsecutiveSelectedDays,
  type MyAnnualLeavePlanResponse,
} from "@/lib/annual-leave-submission";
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
};

export function AnnualLeaveSubmissionDialog({
  open,
  onOpenChange,
  userId,
  plan,
}: Props) {
  const {
    targetYear,
    entitledDays,
    holidays,
    holidayNames,
    holidayKinds,
    schedules,
    staffType,
    window,
    submission,
  } = plan;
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

  const isApproved = submission?.status === "APPROVED";
  const isClosed = !window || !window.isOpen;
  const readOnly = isApproved || isClosed || entitledDays <= 0;

  useEffect(() => {
    if (!open) return;
    setSelected(submission?.dates ? [...submission.dates].sort() : []);
    setNote(submission?.note ?? "");
    setStep("calendar");
    if (submission?.dates?.length) {
      const firstMonth = Number(submission.dates[0].split("-")[1]) - 1;
      setMonth(Number.isFinite(firstMonth) ? Math.max(0, Math.min(11, firstMonth)) : 0);
    } else {
      setMonth(0);
    }
  }, [open, submission]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const checkWorking = useMemo(
    () => (iso: string) => isWorkingDayKey(iso, staffType, schedules, holidaySet),
    [holidaySet, schedules, staffType],
  );

  const maxConsecutive = useMemo(
    () => maxConsecutiveSelectedDays(selected, checkWorking),
    [selected, checkWorking],
  );

  const exceedsEntitlement = selected.length > entitledDays;
  const exceedsConsecutive = maxConsecutive > MAX_CONSECUTIVE;
  const canContinue =
    !readOnly &&
    selected.length > 0 &&
    !exceedsEntitlement &&
    !exceedsConsecutive;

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
    if (!checkWorking(iso)) return;
    setSelected((prev) => {
      if (prev.includes(iso)) {
        return prev.filter((d) => d !== iso);
      }
      return [...prev, iso].sort();
    });
  };

  const handleSubmit = async () => {
    if (!canContinue) return;
    try {
      await submitMutation.mutateAsync({
        userId,
        targetYear,
        dates: selected,
        note: note.trim() || undefined,
      });
      onOpenChange(false);
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const remaining = entitledDays - selected.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-slate-200/80 px-5 py-4 dark:border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900 dark:text-foreground">
                <CalendarDays className="size-5 text-[#224c94] dark:text-[#f4b700]" />
                {targetYear} Annual Leave Submission
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                {window
                  ? `Submission deadline: ${formatShortIsoDate(window.deadline)}`
                  : "Submission window is not currently open."}
              </DialogDescription>
            </div>
            {submission && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[submission.status]}`}
              >
                {ANNUAL_SUBMISSION_STATUS_LABELS[submission.status]}
              </span>
            )}
          </div>
        </DialogHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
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
              label="Selected"
              value={`${selected.length} / ${entitledDays}`}
              tone={exceedsEntitlement ? "danger" : selected.length > 0 ? "active" : "default"}
            />
            <StatPill
              label="Remaining"
              value={`${Math.max(0, remaining)} days`}
              tone={remaining < 0 ? "danger" : "default"}
            />
            <StatPill
              label="Longest streak"
              value={`${maxConsecutive} / ${MAX_CONSECUTIVE}`}
              tone={exceedsConsecutive ? "danger" : "default"}
            />
          </div>

          {/* Live validation warnings */}
          {(exceedsEntitlement || exceedsConsecutive) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                {exceedsEntitlement && (
                  <p>
                    You selected {selected.length} days, which exceeds your {targetYear} annual leave entitlement ({entitledDays} days).
                  </p>
                )}
                {exceedsConsecutive && (
                  <p>
                    Maximum {MAX_CONSECUTIVE} consecutive leave days allowed (longest streak is {maxConsecutive} days). Leave at least one working day gap between blocks.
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
                  const active = month === idx;
                  const count = monthCounts[idx];
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setMonth(idx)}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[#071b3c] bg-[#071b3c] text-white dark:border-[#f4b700] dark:bg-[#f4b700] dark:text-[#071b3c]"
                          : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-muted/60"
                      }`}
                    >
                      <span>{label}</span>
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
                    onClick={() => setMonth((m) => Math.max(0, m - 1))}
                    disabled={month === 0}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-border dark:text-slate-300 dark:hover:bg-muted cursor-pointer"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <p className="text-sm font-bold text-slate-900 dark:text-foreground">
                    {MONTH_NAMES[month]} {targetYear}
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
                    const isSelected = selectedSet.has(cell.iso);
                    const holidayLabel =
                      holidayNames[cell.iso] ??
                      (slList.length > 0
                        ? slList.map((h) => h.name).join(" · ")
                        : isHoliday
                          ? "Public / Company Holiday"
                          : "Weekly Off Day");

                    const disabledCls =
                      kind === "company"
                        ? "cursor-not-allowed border border-violet-200/90 border-l-[3px] border-l-violet-500 bg-violet-100 text-violet-900 dark:border-violet-800/70 dark:border-l-violet-400 dark:bg-violet-950/55 dark:text-violet-200"
                        : isHoliday
                          ? "cursor-not-allowed border border-amber-200/90 border-l-[3px] border-l-amber-500 bg-amber-100 text-amber-900 dark:border-amber-800/70 dark:border-l-amber-400 dark:bg-amber-950/55 dark:text-amber-200"
                          : "cursor-not-allowed border border-slate-200/90 border-l-[3px] border-l-slate-400 bg-slate-200/70 text-slate-500 dark:border-slate-700/70 dark:border-l-slate-500 dark:bg-slate-800/60 dark:text-slate-400";

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={!working || readOnly}
                        onClick={() => toggleDate(cell.iso)}
                        title={!working ? holidayLabel : isSelected ? "Click to remove" : "Click to select"}
                        className={`relative flex h-10 sm:h-11 flex-col items-center justify-center rounded-xl text-xs font-medium transition-all ${
                          !working
                            ? disabledCls
                            : isSelected
                              ? "cursor-pointer bg-[#071b3c] text-white shadow-sm ring-2 ring-[#f4b700] hover:bg-[#224c94] dark:bg-[#f4b700] dark:text-[#071b3c] dark:ring-[#f4b700]/60"
                              : readOnly
                                ? "cursor-default bg-white text-slate-700 dark:bg-card dark:text-slate-200"
                                : "cursor-pointer border border-slate-200/80 bg-white text-slate-800 hover:border-[#224c94] hover:bg-blue-50/70 dark:border-border dark:bg-card dark:text-slate-100 dark:hover:border-[#f4b700] dark:hover:bg-muted/60"
                        }`}
                      >
                        <span>{cell.day}</span>
                        {isHoliday && (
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
                  Review your {targetYear} Annual Leave Summary
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Confirm your selected dates before submitting to HR for approval.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3 dark:border-border dark:bg-card">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-muted-foreground">
                  Selected Date Blocks ({ranges.length})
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
                  <span>Total annual leave days</span>
                  <span>
                    {selected.length} of {entitledDays} entitled days ({remaining} remaining)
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
                pending={submitMutation.isPending}
                disabled={!canContinue}
                className="btn-primary inline-flex h-9 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium shadow-md"
              >
                {submission?.status === "REJECTED"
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
