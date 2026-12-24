"use client";

import { motion } from "framer-motion";
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Laptop,
  LogOut,
  Package,
  type LucideIcon,
} from "lucide-react";
import type { ResignationRecord } from "@/lib/staff-requests";
import { cn } from "@/lib/utils";

const STEPS: Array<{ key: string; label: string; icon: LucideIcon }> = [
  { key: "submitted", label: "Submitted", icon: LogOut },
  { key: "confirmed", label: "Confirmed", icon: ClipboardCheck },
  { key: "work", label: "Work handover", icon: Briefcase },
  { key: "admin", label: "Admin assets", icon: Package },
  { key: "it", label: "IT assets", icon: Laptop },
  { key: "ready", label: "HR close", icon: CheckCircle2 },
];

function stepIndex(row: ResignationRecord) {
  if (row.status === "RESIGNED" || row.status === "COMPLETED") return 5;
  if (row.itHandoverStatus === "COMPLETED") return 5;
  if (row.adminHandoverStatus === "COMPLETED") return 4;
  if (row.workHandoverStatus === "COMPLETED" || row.workHandoverStatus === "INITIATED") return 3;
  if (row.status === "CONFIRMED") return 2;
  return 1;
}

export function OffboardingTimeline({ row }: { row: ResignationRecord }) {
  const active = stepIndex(row);
  const progress = active / (STEPS.length - 1);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-border dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
          Offboarding progress
        </p>
        <p className="font-sans text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
          {row.progressPercent}%
        </p>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
          style={{ width: `${row.progressPercent}%` }}
        />
      </div>
      <div className="hidden sm:block">
        <div className="relative px-1 pt-1">
          <div className="pointer-events-none absolute left-[8%] right-[8%] top-5 z-0 h-1.5 -translate-y-1/2 rounded-full bg-slate-200 dark:bg-slate-700" />
          <motion.div
            className="pointer-events-none absolute left-[8%] top-5 z-0 h-1.5 -translate-y-1/2 origin-left rounded-full bg-emerald-500"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            style={{ width: "84%" }}
          />
          <ol className="relative z-10 grid grid-cols-6 gap-1">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const complete = index < active || row.progressPercent === 100;
              const current = index === active && row.progressPercent < 100;
              return (
                <li key={step.key} className="flex flex-col items-center gap-2 text-center">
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
          const complete = index < active || row.progressPercent === 100;
          const current = index === active && row.progressPercent < 100;
          return (
            <li
              key={step.key}
              className={cn(
                "rounded-lg border px-3 py-2 font-sans text-xs",
                complete && "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
                current && "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
                !complete && !current && "border-slate-200 text-slate-500 dark:border-border",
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
