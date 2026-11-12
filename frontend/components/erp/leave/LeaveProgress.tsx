"use client";

import { motion } from "framer-motion";
import { FilePenLine, PartyPopper, ThumbsUp, X } from "lucide-react";
import type { LeaveStatus } from "@/lib/leave";
import { cn } from "@/lib/utils";

const FULL_STEPS = [
  { key: "submitted", label: "Submitted", emoji: "📝", Icon: FilePenLine },
  { key: "hod", label: "HOD approved", emoji: "✅", Icon: ThumbsUp },
  { key: "hr", label: "HR approved", emoji: "🎉", Icon: PartyPopper },
] as const;

export function leaveRejectedBy(
  status: LeaveStatus,
  hodApprovedAt?: string | null,
  skipHod = false,
): "HOD" | "HR" | null {
  if (status !== "REJECTED") return null;
  if (skipHod || hodApprovedAt) return "HR";
  return "HOD";
}

export function LeaveProgress({
  status,
  hodApprovedAt,
  skipHod = false,
}: {
  status: LeaveStatus;
  hodApprovedAt?: string | null;
  skipHod?: boolean;
}) {
  const steps = FULL_STEPS.filter((step) => !(skipHod && step.key === "hod"));
  const current = skipHod ? skipHodStepIndex(status) : stepIndex(status, hodApprovedAt);
  const failed = status === "REJECTED" || status === "CANCELLED";
  const last = steps.length - 1;
  const pct = last === 0 ? 1 : current / last;
  const rejectedBy = leaveRejectedBy(status, hodApprovedAt, skipHod);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 py-4 dark:border-border dark:bg-muted/30 sm:px-4">
      <ol className={cn("relative grid", skipHod ? "grid-cols-2" : "grid-cols-3")}>
        <div className="pointer-events-none absolute top-5 right-[16%] left-[16%] h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-border sm:top-6">
          <motion.div
            className={cn(
              "h-full rounded-full",
              failed ? "bg-rose-300/80 dark:bg-rose-700/70" : "bg-gradient-to-r from-gold/80 to-gold",
            )}
            initial={false}
            animate={{ width: `${Math.max(8, pct * 100)}%` }}
            transition={{ duration: 0.55, ease: "easeOut" }}
          />
        </div>
        {steps.map((step, index) => {
          // Completed steps stay behind the rejection point (Submitted never shows as rejected).
          const completed = failed ? index < current : index <= current;
          const active = index === current && !failed && status !== "APPROVED";
          const rejectedHere = failed && index === current;
          const approved = status === "APPROVED" && completed;
          const Icon = rejectedHere ? X : step.Icon;
          const label = rejectedHere
            ? status === "CANCELLED"
              ? "Cancelled"
              : rejectedBy === "HR"
                ? "HR rejected"
                : "HOD rejected"
            : step.label;
          return (
            <li key={step.key} className="relative z-10 flex flex-col items-center gap-1.5 text-center">
              <motion.span
                key={`${step.key}-${completed ? "done" : "todo"}-${rejectedHere ? "x" : "ok"}`}
                initial={{ scale: 0.78, opacity: 0.65 }}
                animate={{
                  scale: active ? 1.08 : 1,
                  opacity: 1,
                  boxShadow: active
                    ? "0 0 0 6px rgba(244, 183, 0, 0.16)"
                    : approved || completed
                      ? "0 6px 14px rgba(244, 183, 0, 0.28)"
                      : "0 1px 2px rgba(15, 23, 42, 0.06)",
                }}
                transition={{ type: "spring", stiffness: 380, damping: 22 }}
                className={cn(
                  "grid size-10 place-items-center rounded-full border text-sm sm:size-12",
                  rejectedHere
                    ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                    : approved || completed
                      ? "border-gold bg-gold text-gold-foreground"
                      : "border-slate-200 bg-card text-slate-400 dark:border-border",
                )}
                aria-hidden
              >
                {rejectedHere ? (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="text-base leading-none sm:text-lg"
                  >
                    ❌
                  </motion.span>
                ) : completed ? (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0, rotate: -12 }}
                    animate={{
                      scale: 1,
                      opacity: 1,
                      rotate: 0,
                      y: active ? [0, -1.5, 0] : 0,
                    }}
                    transition={
                      active
                        ? { y: { duration: 1.6, repeat: Infinity, ease: "easeInOut" }, duration: 0.35 }
                        : { type: "spring", stiffness: 420, damping: 18 }
                    }
                    className="text-base leading-none sm:text-lg"
                  >
                    {step.emoji}
                  </motion.span>
                ) : (
                  <Icon className="size-4 sm:size-5" />
                )}
              </motion.span>
              <span
                className={cn(
                  "font-sans text-[10px] leading-tight sm:text-xs",
                  rejectedHere
                    ? "font-medium text-rose-700 dark:text-rose-300"
                    : completed
                      ? "font-medium text-slate-800 dark:text-slate-100"
                      : "text-slate-400",
                )}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function stepIndex(status: LeaveStatus, hodApprovedAt?: string | null) {
  if (status === "APPROVED") return 2;
  if (status === "PENDING_HR") return 1;
  if (status === "REJECTED") {
    // HOD reject → mark the HOD step (Submitted stays completed).
    // HR reject after HOD approve → mark the HR step.
    return hodApprovedAt ? 2 : 1;
  }
  if (status === "CANCELLED") {
    return hodApprovedAt ? 1 : 0;
  }
  return 0;
}

function skipHodStepIndex(status: LeaveStatus) {
  if (status === "APPROVED") return 1;
  if (status === "REJECTED") return 1; // HR step
  if (status === "CANCELLED") return 0;
  return 0;
}
