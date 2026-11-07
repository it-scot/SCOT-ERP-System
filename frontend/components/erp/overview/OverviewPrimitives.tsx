"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const overviewCard =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 sm:p-5";

export type OverviewSummaryCard = {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone: string;
  hint?: string;
};

export function OverviewSummaryCards({
  cards,
  loading,
  columnsClassName = "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
}: {
  cards: OverviewSummaryCard[];
  loading?: boolean;
  columnsClassName?: string;
}) {
  return (
    <div className={cn("grid gap-3", columnsClassName)}>
      {cards.map((card, index) => (
        <motion.div
          key={card.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05, duration: 0.35 }}
          whileHover={{ y: -2 }}
          className={cn(overviewCard, "transition-shadow duration-300 hover:shadow-md")}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {loading ? "…" : card.value}
              </p>
              {card.hint ? (
                <p className="mt-1 font-sans text-[11px] text-slate-400">{card.hint}</p>
              ) : null}
            </div>
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl",
                card.tone,
              )}
            >
              <card.icon className="size-4.5" />
            </span>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

export function OverviewPanel({
  title,
  subtitle,
  icon: Icon,
  children,
  delay = 0.2,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className={cn(overviewCard, className)}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 font-sans text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {Icon ? <Icon className="size-4 shrink-0 text-steel dark:text-primary" /> : null}
      </div>
      {children}
    </motion.section>
  );
}

export function OverviewEmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-border">
      <p className="font-sans text-sm text-slate-500">{text}</p>
    </div>
  );
}

export function OverviewQuickLinks({
  links,
}: {
  links: Array<{ href: string; label: string; primary?: boolean }>;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.12, duration: 0.35 }}
      className="flex flex-wrap gap-2"
    >
      {links.map((link) => (
        <Link
          key={link.href + link.label}
          href={link.href}
          className={cn(
            "inline-flex h-10 cursor-pointer items-center rounded-lg px-4 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98]",
            link.primary ? "btn-primary" : "btn-outline",
          )}
        >
          {link.label}
        </Link>
      ))}
    </motion.div>
  );
}
