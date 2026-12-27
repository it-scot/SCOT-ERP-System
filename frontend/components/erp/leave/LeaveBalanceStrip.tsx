"use client";

import { motion } from "framer-motion";
import { CalendarDays, Clock3, TreePalm } from "lucide-react";
import { describeClientAnnualEntitlement } from "@/lib/annual-leave-submission";
import {
  formatCasualBalance,
  formatLeaveDays,
  pickBalance,
  type MyLeaveBalancesResponse,
} from "@/lib/leave";

export function LeaveBalanceStrip({
  data,
  loading,
}: {
  data?: MyLeaveBalancesResponse;
  loading?: boolean;
}) {
  const annual = pickBalance(data?.balances, "ANNUAL");
  const casual = pickBalance(data?.balances, "CASUAL");
  const casualLabel = formatCasualBalance(Math.max(0, casual?.remaining ?? 0));
  const compOff = data?.compOff?.remaining ?? pickBalance(data?.balances, "COMP_OFF")?.remaining ?? 0;
  const annualBasis = describeClientAnnualEntitlement(
    data?.user?.joinedAt,
    data?.year ?? new Date().getFullYear(),
  );

  const cards = [
    {
      label: "Annual",
      value: formatLeaveDays(Math.max(0, annual?.remaining ?? 0)),
      hint: annualBasis
        ? `${formatLeaveDays(annual?.entitled ?? 0)} entitled · ${annualBasis}`
        : `${formatLeaveDays(annual?.entitled ?? 0)} entitled`,
      icon: CalendarDays,
    },
    {
      label: "Casual",
      value: casualLabel,
      hint: `${formatLeaveDays(casual?.entitled ?? 0)} entitled`,
      icon: Clock3,
    },
    {
      label: "Comp-off",
      value: formatLeaveDays(Math.max(0, compOff)),
      hint: "Lieu leave earned",
      icon: TreePalm,
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {cards.map((card, index) => (
        <motion.div
          key={card.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 * index }}
          className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
        >
          <p className="flex items-center gap-2 font-sans text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
            <card.icon className="size-3.5 text-steel dark:text-primary" />
            {card.label}
          </p>
          {loading ? (
            <div className="mt-3 h-8 w-24 animate-pulse rounded-lg bg-muted" />
          ) : (
            <>
              <p className="mt-2 font-sans text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {card.value}
              </p>
              <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">{card.hint}</p>
            </>
          )}
        </motion.div>
      ))}
    </div>
  );
}
