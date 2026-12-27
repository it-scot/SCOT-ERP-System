"use client";

import { motion } from "framer-motion";
import { CalendarDays } from "lucide-react";
import { describeClientAnnualEntitlement } from "@/lib/annual-leave-submission";
import { LEAVE_TYPE_LABELS, PRIMARY_LEAVE_TYPES, pickBalance, type LeaveBalance } from "@/lib/leave";
import { formatProfileDate } from "@/lib/users";

export function LeaveBalanceCards({
  joinedAt,
  balances,
  year = new Date().getFullYear(),
}: {
  joinedAt?: string | null;
  balances: LeaveBalance[];
  year?: number;
}) {
  const annualBasis = describeClientAnnualEntitlement(joinedAt, year);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
      >
        <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
          Joined date
        </p>
        <div className="mt-3 flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-[#071b3c] text-white dark:bg-primary">
            <CalendarDays className="size-4" />
          </div>
          <p className="font-sans text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatProfileDate(joinedAt)}
          </p>
        </div>
      </motion.div>
      {PRIMARY_LEAVE_TYPES.map((type, index) => {
        const row = pickBalance(balances, type);
        const entitled = row?.entitled ?? 0;
        const remaining = Math.max(0, row?.remaining ?? 0);
        const pct = entitled > 0 ? Math.round((remaining / entitled) * 100) : 0;
        return (
          <motion.div
            key={type}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 * (index + 1) }}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
          >
            <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {LEAVE_TYPE_LABELS[type]}
            </p>
            <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {remaining}
              <span className="ml-1 text-sm font-medium text-slate-500">/ {entitled} days</span>
            </p>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              {type === "ANNUAL" && annualBasis
                ? `Remaining of ${entitled} entitled · ${annualBasis}`
                : `Remaining of ${entitled} entitled`}
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <motion.div
                className="h-full rounded-full bg-[#f4b700]"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.7, delay: 0.15 }}
              />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
