"use client";

import { motion } from "framer-motion";
import { Info, Paperclip, UploadCloud, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LeaveBalanceStrip } from "@/components/erp/leave/LeaveBalanceStrip";
import { useApplyLeave, useMyLeaveBalances, useMyLeaveRequests } from "@/hooks/use-leave";
import { useSettings } from "@/hooks/use-settings";
import { assertTicketAttachmentFile, TICKET_ATTACHMENT_ACCEPT } from "@/lib/files";
import {
  isoDate,
  LEAVE_TYPE_LABELS,
  leaveTypeOptions,
  remainingOf,
  SHORT_LEAVE_LABELS,
  SHORT_LEAVE_OPTIONS,
  summarizeLeaveDateRange,
  validateLeaveDraft,
  type LeaveType,
  type ShortLeaveDuration,
} from "@/lib/leave";
import { cvFileToDataUrl } from "@/lib/profile";
import type { Gender, MaritalStatus, WorkSchedule } from "@/lib/users";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

export function ApplyLeaveForm({
  userId,
  gender,
  maritalStatus,
  schedules,
  onSuccess,
}: {
  userId: string;
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
  schedules?: WorkSchedule[];
  onSuccess?: () => void;
}) {
  const year = new Date().getFullYear();
  const balancesQuery = useMyLeaveBalances(userId, year);
  const requestsQuery = useMyLeaveRequests(userId);
  const apply = useApplyLeave(userId);
  const settingsQuery = useSettings();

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

  const [type, setType] = useState<LeaveType>("CASUAL");
  const [startDate, setStartDate] = useState(isoDate());
  const [endDate, setEndDate] = useState(isoDate());
  const [shortLeaveDuration, setShortLeaveDuration] = useState<ShortLeaveDuration>("MIN_30");
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    const current = options.find((row) => row.type === type);
    if (current && !current.hidden && !current.disabled) return;
    const first = options.find((row) => !row.hidden && !row.disabled);
    if (first) setType(first.type);
  }, [options, type]);

  const singleDay = type === "SHORT_LEAVE" || type === "HALF_DAY" || isHalfDay;

  useEffect(() => {
    if (singleDay) setEndDate(startDate);
  }, [singleDay, startDate]);

  useEffect(() => {
    if (type === "HALF_DAY") setIsHalfDay(true);
    if (type === "SHORT_LEAVE") setIsHalfDay(false);
  }, [type]);

  const errors = useMemo(
    () =>
      validateLeaveDraft({
        type,
        startDate,
        endDate: singleDay ? startDate : endDate,
        reason,
        isHalfDay: type === "HALF_DAY" ? true : isHalfDay,
        shortLeaveDuration: type === "SHORT_LEAVE" ? shortLeaveDuration : null,
        existing: requestsQuery.data ?? [],
        schedules,
        balances: balancesQuery.data?.balances,
        compOffRemaining,
      }),
    [
      balancesQuery.data?.balances,
      compOffRemaining,
      endDate,
      isHalfDay,
      reason,
      requestsQuery.data,
      schedules,
      shortLeaveDuration,
      singleDay,
      startDate,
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
        isHalfDay: type === "HALF_DAY" ? true : isHalfDay,
        shortLeaveDuration: type === "SHORT_LEAVE" ? shortLeaveDuration : null,
        schedules,
      }),
    [endDate, isHalfDay, schedules, shortLeaveDuration, singleDay, startDate, type],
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
        shortLeaveDuration: type === "SHORT_LEAVE" ? shortLeaveDuration : undefined,
        isHalfDay: type === "HALF_DAY" ? true : isHalfDay,
        reason: reason.trim(),
        attachmentUrl,
      });
      setReason("");
      setFile(null);
      setIsHalfDay(false);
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
              if (next !== "CASUAL" && next !== "ANNUAL") setIsHalfDay(false);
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

        {type === "SHORT_LEAVE" && (
          <div className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Duration</span>
            <div className="flex flex-wrap gap-2">
              {SHORT_LEAVE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setShortLeaveDuration(option)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]",
                    shortLeaveDuration === option
                      ? "border-gold bg-navy text-navy-foreground"
                      : "border-slate-200 bg-white text-slate-700 dark:border-border dark:bg-card dark:text-slate-300",
                  )}
                >
                  {SHORT_LEAVE_LABELS[option]}
                </button>
              ))}
            </div>
          </div>
        )}

        {(type === "CASUAL" || type === "ANNUAL") && (
          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 dark:border-border dark:bg-card/80 md:col-span-2">
            <span className="text-sm text-slate-700 dark:text-slate-200">Half day</span>
            <button
              type="button"
              role="switch"
              aria-checked={isHalfDay}
              onClick={() => setIsHalfDay((value) => !value)}
              className={cn(
                "relative h-6 w-11 rounded-full transition-colors",
                isHalfDay ? "bg-gold" : "bg-slate-200 dark:bg-slate-700",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform",
                  isHalfDay && "translate-x-5",
                )}
              />
            </button>
          </label>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {singleDay ? "Date" : "Start date"}
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className={field}
          />
        </label>
        {!singleDay && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</span>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(event) => setEndDate(event.target.value)}
              className={field}
            />
          </label>
        )}

        {dateSummary && (
          <div
            className={cn(
              "flex gap-2.5 rounded-xl border px-3.5 py-3 md:col-span-2",
              dateSummary.billedDays <= 0 && type !== "SHORT_LEAVE"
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
              {dateSummary.billedDays <= 0 && type !== "SHORT_LEAVE" && (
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
          <p className="font-sans text-xs font-medium text-amber-800 dark:text-amber-300">Please fix before submitting</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 font-sans text-xs text-amber-700 dark:text-amber-400">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={!canSubmit}
          onClick={() => void submit()}
          className="btn-primary h-10 rounded-lg px-5 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
        >
          {apply.isPending ? "Submitting…" : "Submit leave request"}
        </motion.button>
      </div>
    </div>
  );
}
