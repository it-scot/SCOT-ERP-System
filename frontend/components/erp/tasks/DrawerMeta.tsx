"use client";

import { motion } from "framer-motion";
import { X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function DrawerMetaRow({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2.5 dark:border-border dark:bg-card/70">
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          tone ?? "bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold",
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase">
          {label}
        </p>
        <p className="mt-0.5 break-words [overflow-wrap:anywhere] font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
          {value}
        </p>
      </div>
    </div>
  );
}

export function DrawerSection({
  title,
  icon: Icon,
  delay = 0,
  action,
  children,
  className,
}: {
  title: string;
  icon?: LucideIcon;
  delay?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.28 }}
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="size-3.5 text-steel dark:text-gold" /> : null}
          <h3 className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {title}
          </h3>
        </div>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

export function DrawerDarkHeader({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  leading,
  badges,
  onClose,
  trailing,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** Optional avatar / custom mark; replaces the Lucide icon when set. */
  leading?: React.ReactNode;
  badges?: React.ReactNode;
  onClose: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden border-b border-slate-200/80 dark:border-border">
      <div className="absolute inset-0 bg-gradient-to-br from-navy/90 via-[#12407a] to-steel dark:from-navy dark:via-[#0b274f] dark:to-[#163a6e]" />
      <div className="absolute -top-10 -right-8 size-36 rounded-full bg-gold/20 blur-2xl" />
      <div className="relative flex items-start justify-between gap-3 px-4 py-5 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            {leading ? (
              leading
            ) : Icon ? (
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15 text-gold ring-1 ring-white/25 backdrop-blur-sm">
                <Icon className="size-5" />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="font-sans text-[11px] font-medium tracking-wide text-white/70 uppercase">
                {eyebrow}
              </p>
              <h2 className="mt-0.5 break-words font-sans text-lg font-bold tracking-tight text-white sm:text-xl">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-1 break-words font-sans text-sm text-white/70">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {badges ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">{badges}</div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {trailing}
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
