"use client";

import { motion } from "framer-motion";
import { CheckCircle2, ClipboardList, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import { cn } from "@/lib/utils";

export type BookingSummaryRow = {
  label: string;
  value: ReactNode;
};

export const BOOKING_WIZARD_STEPS: Array<{
  id: "details" | "summary";
  label: string;
  Icon: LucideIcon;
}> = [
  { id: "details", label: "Details", Icon: ClipboardList },
  { id: "summary", label: "Summary", Icon: CheckCircle2 },
];

export type BookingWizardStepId = (typeof BOOKING_WIZARD_STEPS)[number]["id"];

/** Staff-form-style progress: Step N of 2, icon circles, filling connector. */
export function BookingWizardProgress({
  step,
  onGoToStep,
  className,
}: {
  step: BookingWizardStepId;
  /** Allow jumping back to a completed step (Details). */
  onGoToStep?: (step: BookingWizardStepId) => void;
  className?: string;
}) {
  const stepIndex = step === "details" ? 0 : 1;
  const current = BOOKING_WIZARD_STEPS[stepIndex]!;
  const progress = stepIndex / (BOOKING_WIZARD_STEPS.length - 1);

  return (
    <div className={cn("border-b border-slate-200/80 pb-3 dark:border-slate-700", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
          Step {stepIndex + 1} of {BOOKING_WIZARD_STEPS.length}
          <span className="ml-1.5 text-slate-400 dark:text-slate-500">· {current.label}</span>
        </p>
      </div>
      <div className="relative px-1 pt-0.5">
        <div className="pointer-events-none absolute top-4 left-[22%] right-[22%] z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
        <motion.div
          className="pointer-events-none absolute top-4 left-[22%] z-0 h-1.5 w-[56%] origin-left -translate-y-1/2 rounded-full bg-emerald-500 dark:bg-emerald-400"
          initial={false}
          animate={{ scaleX: progress }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
        <ol className="relative z-10 grid grid-cols-2 gap-1">
          {BOOKING_WIZARD_STEPS.map((wizardStep, index) => {
            const complete = index < stepIndex;
            const isCurrent = index === stepIndex;
            const future = index > stepIndex;
            const Icon = wizardStep.Icon;
            return (
              <li key={wizardStep.id} className="flex flex-col items-center text-center">
                <button
                  type="button"
                  disabled={index > stepIndex}
                  onClick={() => {
                    if (index < stepIndex) onGoToStep?.(wizardStep.id);
                  }}
                  className={cn(
                    "relative z-10 inline-flex rounded-full bg-white p-0.5 dark:bg-slate-900",
                    index < stepIndex && "cursor-pointer",
                    index > stepIndex && "cursor-not-allowed",
                  )}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={wizardStep.label}
                >
                  <motion.span
                    initial={false}
                    animate={{ scale: isCurrent ? 1.08 : 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    className={cn(
                      "grid size-8 place-items-center rounded-full border-2 shadow-sm sm:size-9",
                      complete &&
                        "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-300",
                      isCurrent &&
                        "border-amber-400 bg-amber-50 text-amber-800 ring-4 ring-amber-200/60 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900/50",
                      future &&
                        "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500",
                    )}
                  >
                    <Icon className="size-3.5 sm:size-4" aria-hidden />
                  </motion.span>
                </button>
                <span
                  className={cn(
                    "mt-1.5 font-sans text-[10px] font-medium leading-tight sm:text-[11px]",
                    complete && "text-emerald-700 dark:text-emerald-300",
                    isCurrent && "text-amber-800 dark:text-amber-200",
                    future && "text-slate-400 dark:text-slate-500",
                  )}
                >
                  {wizardStep.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Summary card + Back / Confirm booking (step 2 body). */
export function BookingSummaryStep({
  title = "Review booking",
  description,
  rows,
  pending = false,
  pendingLabel = "Booking…",
  confirmLabel = "Confirm booking",
  onBack,
  onConfirm,
  className,
}: {
  title?: string;
  description?: string;
  rows: BookingSummaryRow[];
  pending?: boolean;
  pendingLabel?: string;
  confirmLabel?: string;
  onBack: () => void;
  onConfirm: () => void | Promise<unknown>;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div>
        <h3 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        {description ? (
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">{description}</p>
        ) : null}
      </div>
      <dl className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 dark:border-border dark:bg-muted/20">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid gap-1 border-b border-slate-200/70 px-3 py-2.5 last:border-b-0 sm:grid-cols-[8.5rem_1fr] sm:gap-3 dark:border-border/80"
          >
            <dt className="font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {row.label}
            </dt>
            <dd className="min-w-0 font-sans text-sm text-slate-800 dark:text-slate-100">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onBack}
          disabled={pending}
          className="btn-outline h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50 cursor-pointer"
        >
          Back
        </button>
        <WriteButton
          type="button"
          pending={pending}
          onClick={() => onConfirm()}
          className="btn-primary h-10 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          {pending ? pendingLabel : confirmLabel}
        </WriteButton>
      </div>
    </div>
  );
}

/** Human-readable repeat line for the booking summary step. */
export function formatBookingRepeatSummary(input: {
  recurring: boolean;
  rule: "WEEKLY" | "BIWEEKLY";
  count: number;
  dates: string[];
  formatDate: (date: string) => string;
}) {
  if (!input.recurring) return "Does not repeat";
  const pattern = input.rule === "WEEKLY" ? "Weekly" : "Biweekly";
  const first = input.dates[0];
  const last = input.dates[input.dates.length - 1];
  if (!first || !last) return `${pattern} · ${input.count} times`;
  if (first === last) return `${pattern} · ${input.count} times · ${input.formatDate(first)}`;
  return `${pattern} · ${input.count} times · ${input.formatDate(first)} → ${input.formatDate(last)}`;
}
