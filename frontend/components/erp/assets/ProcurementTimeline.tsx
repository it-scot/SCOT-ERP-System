"use client";

import { motion } from "framer-motion";
import {
  PROCUREMENT_TIMELINE_STEPS,
  procurementTimelineIndex,
  procurementTimelineProgress,
  type ProcurementStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

function StepCircle({
  emoji,
  complete,
  current,
  rejectedHere,
  future,
  scale,
}: {
  emoji: string;
  complete: boolean;
  current: boolean;
  rejectedHere: boolean;
  future: boolean;
  scale: number;
}) {
  return (
    // Solid pad matches the timeline surface so the connector never shows through.
    <span className="relative z-10 inline-flex rounded-full bg-slate-50 p-1 dark:bg-slate-900">
      <motion.span
        initial={false}
        animate={{ scale }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
        className={cn(
          "grid size-10 place-items-center rounded-full border-2 text-base shadow-sm",
          complete && "border-emerald-400 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950",
          current &&
            "border-amber-400 bg-amber-50 ring-4 ring-amber-200/60 dark:border-amber-500 dark:bg-amber-950 dark:ring-amber-900/50",
          rejectedHere &&
            "border-rose-400 bg-rose-50 ring-4 ring-rose-200/50 dark:border-rose-500 dark:bg-rose-950 dark:ring-rose-900/40",
          future &&
            "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500",
        )}
        aria-current={current ? "step" : undefined}
      >
        <span aria-hidden>{emoji}</span>
      </motion.span>
    </span>
  );
}

export function ProcurementTimeline({
  status,
  rejectionReason,
}: {
  status: ProcurementStatus;
  rejectionReason?: string | null;
}) {
  const activeIndex = procurementTimelineIndex(status);
  const rejected = status === "REJECTED";
  const finished = status === "HANDED_OVER";
  const progress = procurementTimelineProgress(status);
  const lastIndex = PROCUREMENT_TIMELINE_STEPS.length - 1;

  return (
    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-border dark:bg-slate-900">
      <p className="mb-4 font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
        Status timeline
      </p>

      {/* Desktop / tablet: horizontal progress */}
      <div className="hidden sm:block">
        <div className="relative px-1 pt-1">
          <div className="pointer-events-none absolute left-[8.33%] right-[8.33%] top-5 z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className={cn(
              "pointer-events-none absolute left-[8.33%] top-5 z-0 h-1.5 -translate-y-1/2 origin-left rounded-full",
              rejected ? "bg-rose-400 dark:bg-rose-500" : "bg-emerald-500 dark:bg-emerald-400",
            )}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ width: "83.34%" }}
          />
          <ol className="relative z-10 grid grid-cols-6 gap-1">
            {PROCUREMENT_TIMELINE_STEPS.map((step, index) => {
              const complete = !rejected && (finished || index < activeIndex);
              const current = !rejected && !finished && index === activeIndex;
              const rejectedHere = rejected && index === 2;
              const future = !complete && !current && !rejectedHere;

              return (
                <li key={step.status} className="flex flex-col items-center text-center">
                  <StepCircle
                    emoji={rejectedHere ? "❌" : step.emoji}
                    complete={complete}
                    current={current}
                    rejectedHere={rejectedHere}
                    future={future}
                    scale={current || rejectedHere ? 1.08 : 1}
                  />
                  <span
                    className={cn(
                      "mt-2 max-w-[5.5rem] font-sans text-[11px] font-medium leading-tight",
                      complete && "text-emerald-700 dark:text-emerald-300",
                      current && "text-amber-800 dark:text-amber-200",
                      rejectedHere && "text-rose-700 dark:text-rose-300",
                      future && "text-slate-400 dark:text-slate-500",
                    )}
                  >
                    {rejectedHere ? "Rejected" : step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Mobile: vertical progress */}
      <div className="sm:hidden">
        <ol className="relative space-y-0 pl-1">
          <div className="pointer-events-none absolute bottom-3 left-[1.6rem] top-3 z-0 w-1.5 -translate-x-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className={cn(
              "pointer-events-none absolute left-[1.6rem] top-3 z-0 w-1.5 -translate-x-1/2 origin-top rounded-full",
              rejected ? "bg-rose-400 dark:bg-rose-500" : "bg-emerald-500 dark:bg-emerald-400",
            )}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ height: `calc(100% - 1.5rem)` }}
          />
          {PROCUREMENT_TIMELINE_STEPS.map((step, index) => {
            const complete = !rejected && (finished || index < activeIndex);
            const current = !rejected && !finished && index === activeIndex;
            const rejectedHere = rejected && index === 2;
            const future = !complete && !current && !rejectedHere;
            const isLast = index === lastIndex;

            return (
              <li
                key={step.status}
                className={cn("relative z-10 flex items-start gap-3", !isLast && "pb-5")}
              >
                <StepCircle
                  emoji={rejectedHere ? "❌" : step.emoji}
                  complete={complete}
                  current={current}
                  rejectedHere={rejectedHere}
                  future={future}
                  scale={current || rejectedHere ? 1.06 : 1}
                />
                <div className="min-w-0 pt-2">
                  <p
                    className={cn(
                      "font-sans text-sm font-medium leading-tight",
                      complete && "text-emerald-700 dark:text-emerald-300",
                      current && "text-amber-800 dark:text-amber-200",
                      rejectedHere && "text-rose-700 dark:text-rose-300",
                      future && "text-slate-400 dark:text-slate-500",
                    )}
                  >
                    {rejectedHere ? "Rejected" : step.label}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {rejected && rejectionReason && (
        <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-sans text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
          Rejection reason: {rejectionReason}
        </p>
      )}
    </div>
  );
}
