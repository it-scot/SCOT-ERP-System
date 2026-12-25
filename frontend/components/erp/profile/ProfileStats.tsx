"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { useLeaveBalances } from "@/hooks/use-leave";
import { formatCasualBalance, formatLeaveDays, pickBalance } from "@/lib/leave";
import { yearsOfService, type UserDetail } from "@/lib/users";
import { cn } from "@/lib/utils";

const currentYear = new Date().getFullYear();

export function ProfileStats({ user }: { user: UserDetail }) {
  const years = yearsOfService(user.joinedAt);
  const leaveQuery = useLeaveBalances(user.id, currentYear);
  const balances = leaveQuery.data?.balances ?? [];
  const annual = pickBalance(balances, "ANNUAL");
  const casual = pickBalance(balances, "CASUAL");
  const parentalType =
    user.gender === "FEMALE"
      ? "MATERNITY"
      : user.gender === "MALE"
        ? "PATERNITY"
        : null;
  const parentalLabel =
    parentalType === "MATERNITY"
      ? "Maternity"
      : parentalType === "PATERNITY"
        ? "Paternity"
        : null;
  const parental = parentalType ? pickBalance(balances, parentalType) : undefined;
  const annualLeft = Math.max(0, annual?.remaining ?? 0);
  const casualLeft = Math.max(0, casual?.remaining ?? 0);
  const parentalLeft = Math.max(0, parental?.remaining ?? 0);
  const tenurePct = Math.min(100, Math.round((years / 10) * 100));

  const chartData = [
    { name: "Annual", value: annualLeft || 0.01, color: "#f4b700" },
    { name: "Casual", value: casualLeft || 0.01, color: "#224c94" },
    ...(parentalLabel
      ? [{ name: parentalLabel, value: parentalLeft || 0.01, color: "#071b3c" }]
      : []),
  ];

  return (
    <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
      <StatCard delay={0.05} label="Years of service">
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
          <TenureRing percent={tenurePct} years={years} />
          <div className="min-w-0">
            <p className="font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {years < 1 ? `${Math.max(1, Math.round(years * 12))} mo` : years.toFixed(1)}
            </p>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              {years < 1 ? "with SCOT" : "years with SCOT"}
            </p>
          </div>
        </div>
      </StatCard>

      <StatCard delay={0.12} label="Leave remaining">
        {leaveQuery.isLoading ? (
          <div className="mt-4 h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-muted" />
        ) : (
          <div
            className={cn(
              "mt-3 grid min-w-0 gap-2",
              parentalLabel
                ? "grid-cols-1 min-[380px]:grid-cols-3 min-[480px]:grid-cols-2 xl:grid-cols-3"
                : "grid-cols-2",
            )}
          >
            <LeaveMini
              label="Annual"
              leftLabel={formatLeaveDays(annualLeft)}
              totalLabel={formatLeaveDays(annual?.entitled ?? 0)}
              pct={
                (annual?.entitled ?? 0) > 0
                  ? Math.round((annualLeft / (annual?.entitled ?? 1)) * 100)
                  : 0
              }
            />
            <LeaveMini
              label="Casual"
              leftLabel={formatCasualBalance(casualLeft)}
              totalLabel={formatLeaveDays(casual?.entitled ?? 0)}
              pct={
                (casual?.entitled ?? 0) > 0
                  ? Math.round((casualLeft / (casual?.entitled ?? 1)) * 100)
                  : 0
              }
            />
            {parentalLabel && (
              <LeaveMini
                label={parentalLabel}
                leftLabel={formatLeaveDays(parentalLeft)}
                totalLabel={formatLeaveDays(parental?.entitled ?? 0)}
                pct={
                  (parental?.entitled ?? 0) > 0
                    ? Math.round((parentalLeft / (parental?.entitled ?? 1)) * 100)
                    : 0
                }
              />
            )}
          </div>
        )}
      </StatCard>

      <StatCard delay={0.18} label="Leave mix" className="min-[480px]:col-span-2 lg:col-span-1">
        <div className="mt-2 flex min-w-0 flex-col items-center gap-3 min-[480px]:flex-row min-[480px]:items-center lg:flex-col xl:flex-row">
          <div className="relative aspect-square w-full max-w-[148px] shrink-0 min-[480px]:max-w-[128px] lg:max-w-[140px] xl:max-w-[124px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                <Pie
                  data={chartData}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius="52%"
                  outerRadius="86%"
                  paddingAngle={3}
                  stroke="none"
                  isAnimationActive
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full min-w-0 space-y-1.5 font-sans text-xs text-slate-600 min-[480px]:flex-1 dark:text-slate-300">
            {chartData.map((entry) => (
              <li key={entry.name} className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: entry.color }}
                />
                <span className="truncate">{entry.name}</span>
                <span className="ml-auto shrink-0 tabular-nums font-medium">
                  {entry.name === "Casual"
                    ? formatCasualBalance(entry.value === 0.01 ? 0 : entry.value)
                    : `${Math.round(entry.value === 0.01 ? 0 : entry.value)}d`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </StatCard>
    </div>
  );
}

function StatCard({
  label,
  delay,
  children,
  className,
}: {
  label: string;
  delay: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md sm:p-5 dark:border-border dark:bg-card/90",
        className,
      )}
    >
      <p className="font-sans text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </p>
      {children}
    </motion.div>
  );
}

function LeaveMini({
  label,
  leftLabel,
  totalLabel,
  pct,
}: {
  label: string;
  leftLabel: string;
  totalLabel: string;
  pct: number;
}) {
  return (
    <div className="min-w-0">
      <p className="truncate font-sans text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="font-sans text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-slate-100">
        <span className="tabular-nums">{leftLabel}</span>
        <span className="text-[10px] font-medium text-slate-500 sm:text-[11px]">
          {" "}
          / {totalLabel}
        </span>
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <motion.div
          className="h-full rounded-full bg-[#f4b700]"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, delay: 0.2 }}
        />
      </div>
    </div>
  );
}

function TenureRing({ percent, years }: { percent: number; years: number }) {
  const radius = 22;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (percent / 100) * circ;
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0">
      <circle cx="28" cy="28" r={radius} fill="none" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="6" />
      <motion.circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke="#f4b700"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        transform="rotate(-90 28 28)"
      />
      <text
        x="28"
        y="32"
        textAnchor="middle"
        className="fill-slate-800 text-[10px] font-semibold dark:fill-slate-100"
      >
        {years < 1 ? "<1y" : `${Math.floor(years)}y`}
      </text>
    </svg>
  );
}
