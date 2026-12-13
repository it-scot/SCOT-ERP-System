"use client";

import { motion } from "framer-motion";
import {
  Archive,
  CheckCircle2,
  FilePenLine,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  TICKET_TIMELINE_STEPS,
  ticketStatusIndex,
  ticketTimelineProgress,
  type TicketStatus,
} from "@/lib/tickets";
import { cn } from "@/lib/utils";

const TICKET_STEP_ICONS: Record<
  (typeof TICKET_TIMELINE_STEPS)[number]["status"],
  LucideIcon
> = {
  OPEN: FilePenLine,
  IN_PROGRESS: Wrench,
  RESOLVED: CheckCircle2,
  CLOSED: Archive,
};

function StepCircle({
  Icon,
  complete,
  current,
  future,
  scale,
}: {
  Icon: LucideIcon;
  complete: boolean;
  current: boolean;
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
          "grid size-10 place-items-center rounded-full border-2 shadow-sm",
          complete &&
            "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-300",
          current &&
            "border-amber-400 bg-amber-50 text-amber-800 ring-4 ring-amber-200/60 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900/50",
          future &&
            "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500",
        )}
        aria-current={current ? "step" : undefined}
      >
        <Icon className="size-4" aria-hidden />
      </motion.span>
    </span>
  );
}

export function TicketProgress({ status }: { status: TicketStatus }) {
  const activeIndex = ticketStatusIndex(status);
  const finished = status === "CLOSED";
  const progress = ticketTimelineProgress(status);
  const lastIndex = TICKET_TIMELINE_STEPS.length - 1;
  const reopened = status === "REOPENED";

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-border dark:bg-slate-900">
      <p className="mb-4 font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
        Status timeline
      </p>

      {/* Desktop / tablet: horizontal progress */}
      <div className="hidden sm:block">
        <div className="relative px-1 pt-1">
          <div className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-5 z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className="pointer-events-none absolute left-[12.5%] top-5 z-0 h-1.5 -translate-y-1/2 origin-left rounded-full bg-emerald-500 dark:bg-emerald-400"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ width: "75%" }}
          />
          <ol className="relative z-10 grid grid-cols-4 gap-1">
            {TICKET_TIMELINE_STEPS.map((step, index) => {
              const complete = finished || index < activeIndex;
              const current = !finished && index === activeIndex;
              const future = !complete && !current;
              const label =
                step.status === "OPEN" && reopened ? "Reopened" : step.label;
              const Icon = TICKET_STEP_ICONS[step.status];

              return (
                <li key={step.status} className="flex flex-col items-center text-center">
                  <StepCircle
                    Icon={Icon}
                    complete={complete}
                    current={current}
                    future={future}
                    scale={current ? 1.08 : 1}
                  />
                  <span
                    className={cn(
                      "mt-2 max-w-[5.5rem] font-sans text-[11px] font-medium leading-tight",
                      complete && "text-emerald-700 dark:text-emerald-300",
                      current && "text-amber-800 dark:text-amber-200",
                      future && "text-slate-400 dark:text-slate-500",
                    )}
                  >
                    {label}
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
            className="pointer-events-none absolute left-[1.6rem] top-3 z-0 w-1.5 -translate-x-1/2 origin-top rounded-full bg-emerald-500 dark:bg-emerald-400"
            initial={{ scaleY: 0 }}
            animate={{ scaleY: progress }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ height: `calc(100% - 1.5rem)` }}
          />
          {TICKET_TIMELINE_STEPS.map((step, index) => {
            const complete = finished || index < activeIndex;
            const current = !finished && index === activeIndex;
            const future = !complete && !current;
            const isLast = index === lastIndex;
            const label =
              step.status === "OPEN" && reopened ? "Reopened" : step.label;
            const Icon = TICKET_STEP_ICONS[step.status];

            return (
              <li
                key={step.status}
                className={cn("relative z-10 flex items-start gap-3", !isLast && "pb-5")}
              >
                <StepCircle
                  Icon={Icon}
                  complete={complete}
                  current={current}
                  future={future}
                  scale={current ? 1.06 : 1}
                />
                <div className="min-w-0 pt-2">
                  <p
                    className={cn(
                      "font-sans text-sm font-medium leading-tight",
                      complete && "text-emerald-700 dark:text-emerald-300",
                      current && "text-amber-800 dark:text-amber-200",
                      future && "text-slate-400 dark:text-slate-500",
                    )}
                  >
                    {label}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
