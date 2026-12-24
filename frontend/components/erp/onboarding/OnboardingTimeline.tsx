"use client";

import { motion } from "framer-motion";
import {
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  Laptop,
  Package,
  type LucideIcon,
} from "lucide-react";
import type { OnboardingCandidate } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

const STEPS: Array<{ key: string; label: string; icon: LucideIcon }> = [
  { key: "submitted", label: "Submitted", icon: FileCheck2 },
  { key: "confirmed", label: "HR confirmed", icon: ClipboardCheck },
  { key: "hod", label: "HOD items", icon: ClipboardList },
  { key: "it", label: "IT ready", icon: Laptop },
  { key: "admin", label: "Admin ready", icon: Package },
  { key: "joining", label: "Joining ready", icon: CalendarCheck },
  { key: "enrolled", label: "Enrolled", icon: CheckCircle2 },
];

function stepIndex(row: OnboardingCandidate) {
  if (row.status === "ENROLLED") return 6;
  if (row.status === "CONFIRMED") {
    if (row.itReadyAt && row.adminReadyAt) return 5;
    if (row.itReadyAt) return 4;
    if (row.hodItSubmittedAt && row.hodAdminSubmittedAt) return 3;
    return 2;
  }
  if (row.status === "SUBMITTED") return 1;
  return 0;
}

export function OnboardingTimeline({ row }: { row: OnboardingCandidate }) {
  const active = stepIndex(row);
  const progress = row.status === "CANCELLED" ? 0 : active / (STEPS.length - 1);
  const percent = row.progressPercent ?? 0;

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-border dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
          Onboarding progress
        </p>
        <p className="font-sans text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {percent}%
        </p>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            row.status === "CANCELLED" ? "bg-rose-400" : "bg-emerald-500",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="hidden sm:block">
        <div className="relative px-1 pt-1">
          <div className="pointer-events-none absolute top-5 right-[7%] left-[7%] z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className="pointer-events-none absolute top-5 left-[7%] z-0 h-1.5 -translate-y-1/2 origin-left rounded-full bg-emerald-500"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            style={{ width: "86%" }}
          />
          <ol className="relative z-10 grid grid-cols-7 gap-1">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const complete =
                row.status !== "CANCELLED" &&
                (index < active || row.status === "ENROLLED");
              const current =
                row.status !== "CANCELLED" &&
                index === active &&
                row.status !== "ENROLLED";
              return (
                <li
                  key={step.key}
                  className="flex flex-col items-center gap-2 text-center"
                >
                  <span className="relative z-10 inline-flex rounded-full bg-slate-50 p-1 dark:bg-slate-900">
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-full border-2",
                        complete &&
                          "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-300",
                        current &&
                          "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200",
                        !complete &&
                          !current &&
                          "border-slate-200 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                  </span>
                  <span className="font-sans text-[10px] text-slate-600 dark:text-slate-300">
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <ol className="space-y-2 sm:hidden">
        {STEPS.map((step, index) => {
          const complete =
            row.status !== "CANCELLED" &&
            (index < active || row.status === "ENROLLED");
          const current =
            row.status !== "CANCELLED" &&
            index === active &&
            row.status !== "ENROLLED";
          return (
            <li
              key={step.key}
              className={cn(
                "rounded-lg border px-3 py-2 font-sans text-xs",
                complete &&
                  "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
                current &&
                  "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
                !complete &&
                  !current &&
                  "border-slate-200 text-slate-500 dark:border-border",
              )}
            >
              {step.label}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
