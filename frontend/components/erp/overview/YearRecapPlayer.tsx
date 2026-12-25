"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Layers,
  LifeBuoy,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { useActivityRecap } from "@/hooks/use-activity";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import type { ActivityKind } from "@/lib/activity";
import { cn } from "@/lib/utils";

const SLIDE_MS = 5600;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const PERSONA_META: Record<
  ActivityKind,
  {
    title: string;
    subtitle: string;
    body: string;
    icon: LucideIcon;
    accent: string;
  }
> = {
  visit: {
    title: "The Always-On Anchor",
    subtitle: "Pulse of SCOT Campus",
    body: "You checked in so consistently the dashboard practically kept your chair warm.",
    icon: Compass,
    accent: "from-sky-400/30 to-blue-600/30 border-sky-300/40 text-sky-200",
  },
  leave: {
    title: "Balance Architect",
    subtitle: "Master of Planned Time",
    body: "You kept your schedules crisp and HR updated — work-life rhythm done right.",
    icon: CalendarCheck,
    accent: "from-amber-400/30 to-orange-500/30 border-amber-300/40 text-amber-200",
  },
  ticket: {
    title: "Helpdesk VIP",
    subtitle: "Systems Problem Solver",
    body: "Digital Infrastructure knows your tickets by heart — nothing broken escapes your watch.",
    icon: LifeBuoy,
    accent: "from-rose-400/30 to-pink-600/30 border-rose-300/40 text-rose-200",
  },
  booking: {
    title: "Space Orchestrator",
    subtitle: "Campus Venue Pro",
    body: "If campus classrooms had loyalty points, you would already have your name on a wing.",
    icon: Building2,
    accent: "from-[#f4b700]/35 to-amber-600/30 border-[#f4b700]/50 text-[#f9d65c]",
  },
  task: {
    title: "Execution Engine",
    subtitle: "High-Output Finisher",
    body: "Work arrived, checklists cleared, deadlines bowed. Quiet reliability at its best.",
    icon: CheckCircle2,
    accent: "from-emerald-400/30 to-teal-600/30 border-emerald-300/40 text-emerald-200",
  },
  other: {
    title: "Operations Explorer",
    subtitle: "Every Corner Covered",
    body: "You navigated modules and workflows the rest of campus is still discovering.",
    icon: Zap,
    accent: "from-violet-400/30 to-indigo-600/30 border-violet-300/40 text-violet-200",
  },
  mixed: {
    title: "Campus Multitool",
    subtitle: "All-Rounder of the Year",
    body: "Leaves, tickets, bookings, tasks — you balanced every corner of SCOT UMS effortlessly.",
    icon: Layers,
    accent: "from-[#f4b700]/30 to-indigo-500/30 border-[#f4b700]/45 text-[#f9d65c]",
  },
};

type RecapSlide = {
  id: string;
  label: string;
  gradient: string;
  orbA: string;
  orbB: string;
  render: () => ReactNode;
};

function plural(count: number, singular: string, pluralWord: string) {
  return count === 1 ? singular : pluralWord;
}

function formatShortDate(isoDate: string) {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate;
  return `${MONTHS_SHORT[monthIdx]} ${day}, ${parts[0]}`;
}

export function YearRecapPlayer({
  open,
  year,
  onClose,
}: {
  open: boolean;
  year: number;
  onClose: () => void;
}) {
  const actor = useDashboardActor();
  const reduceMotion = useReducedMotion();
  const recap = useActivityRecap(actor.user?.id ?? null, year, open);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const firstName = actor.firstName || actor.displayName?.split(" ")[0] || "Team Member";

  const handleClose = useCallback(() => {
    setIndex(0);
    setPlaying(true);
    onClose();
  }, [onClose]);

  const slides = useMemo<RecapSlide[]>(() => {
    const data = recap.data;
    if (!data) return [];

    const persona = PERSONA_META[data.favoriteKind] ?? PERSONA_META.visit;
    const PersonaIcon = persona.icon;
    const quietYear = data.totals.activeDays === 0;
    const monthlyScores =
      data.monthlyScores && data.monthlyScores.length === 12
        ? data.monthlyScores
        : MONTHS_SHORT.map((month) => ({ month, score: 0 }));
    const maxMonthScore = Math.max(1, ...monthlyScores.map((m) => m.score));
    const peakMonthShort = data.busiestMonth?.name.slice(0, 3) ?? "";

    return [
      {
        id: "cover",
        label: "Intro",
        gradient: "from-[#061530] via-[#0f2b5e] to-[#1d468c]",
        orbA: "bg-[#f4b700]/25",
        orbB: "bg-sky-400/20",
        render: () => (
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              className="relative mb-5 grid size-20 place-items-center rounded-3xl border border-[#f4b700]/45 bg-gradient-to-br from-[#f4b700]/25 via-[#f4b700]/10 to-white/5 shadow-[0_12px_40px_-8px_rgba(244,183,0,0.45)]"
            >
              <Sparkles className="size-9 text-[#f4b700]" />
              <span className="absolute -right-2 -bottom-2 rounded-full border border-[#071b3c] bg-[#f4b700] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#071b3c] shadow">
                {data.year}
              </span>
            </motion.div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f4b700]/35 bg-[#f4b700]/10 px-3 py-1 font-sans text-[11px] font-semibold tracking-[0.18em] text-[#f9d65c] uppercase">
              SCOT Campus · Year in Review
            </span>

            <h3 className="mt-4 font-sans text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {firstName}&apos;s {data.year}
              <span className="block bg-gradient-to-r from-[#f4b700] via-[#ffe082] to-[#f4b700] bg-clip-text text-transparent">
                Campus Recap
              </span>
            </h3>

            <p className="mt-3 max-w-sm font-sans text-sm leading-relaxed text-blue-100/85">
              {quietYear
                ? "Your year is just getting started on SCOT UMS — let's take a quick look at your workspace footprint."
                : "Every login, request, booking, and finished task across SCOT Campus — distilled into your personal highlight reel."}
            </p>

            <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
              <GlassMiniStat label="Active days" value={String(data.totals.activeDays)} />
              <GlassMiniStat label="Actions" value={String(data.totals.actions)} />
              <GlassMiniStat
                label="Best streak"
                value={data.longestStreak > 0 ? `${data.longestStreak}d` : "—"}
              />
            </div>
          </div>
        ),
      },
      {
        id: "presence",
        label: "Presence",
        gradient: "from-[#071b3c] via-[#0c3559] to-[#0f5278]",
        orbA: "bg-cyan-400/25",
        orbB: "bg-[#f4b700]/20",
        render: () => (
          <div className="flex flex-col">
            <SlideBadge icon={CalendarDays} label="Digital Presence" tone="text-cyan-200" />
            <div className="mt-4">
              <p className="font-sans text-6xl font-black tracking-tight tabular-nums text-white sm:text-7xl">
                {data.totals.activeDays}
              </p>
              <p className="mt-1 font-sans text-xl font-bold text-cyan-200">
                {plural(data.totals.activeDays, "active day", "active days")} in {data.year}
              </p>
            </div>

            <p className="mt-3 max-w-md font-sans text-sm leading-relaxed text-blue-100/85">
              {data.totals.activeDays >= 100
                ? "Triple-digit consistency. Your contribution squares lit up the campus calendar all year."
                : data.totals.activeDays >= 20
                  ? "Steady presence across the campus portal — showing up and keeping operations moving."
                  : "Every big season starts with the first few squares on the board."}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <GlassStatCard
                icon={Activity}
                label="Portal visits"
                value={String(data.totals.visits)}
                hint={plural(data.totals.visits, "recorded session", "recorded sessions")}
              />
              <GlassStatCard
                icon={Zap}
                label="Activity score"
                value={String(data.totals.score)}
                hint="visits + 2× actions"
              />
            </div>
          </div>
        ),
      },
      {
        id: "impact",
        label: "Impact",
        gradient: "from-[#081f2c] via-[#0e3c4a] to-[#115e59]",
        orbA: "bg-emerald-400/25",
        orbB: "bg-[#f4b700]/20",
        render: () => (
          <div className="flex flex-col">
            <SlideBadge icon={CheckCircle2} label="Campus Impact" tone="text-emerald-200" />
            <div className="mt-3 flex items-baseline gap-3">
              <p className="font-sans text-5xl font-black tracking-tight tabular-nums text-white sm:text-6xl">
                {data.totals.actions}
              </p>
              <p className="font-sans text-lg font-bold text-emerald-200">
                {plural(data.totals.actions, "action completed", "actions completed")}
              </p>
            </div>
            <p className="mt-2 font-sans text-sm text-emerald-100/80">
              Here is how your work spread across SCOT Campus modules this year:
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3">
              <ModuleTile
                icon={CheckCircle2}
                label="Tasks finished"
                value={data.campus.tasks}
                tint="bg-emerald-400/20 text-emerald-200 border-emerald-300/25"
              />
              <ModuleTile
                icon={Building2}
                label="Room bookings"
                value={data.campus.bookings}
                tint="bg-[#f4b700]/20 text-[#f9d65c] border-[#f4b700]/30"
              />
              <ModuleTile
                icon={LifeBuoy}
                label="Helpdesk tickets"
                value={data.campus.tickets}
                tint="bg-rose-400/20 text-rose-200 border-rose-300/25"
              />
              <ModuleTile
                icon={CalendarCheck}
                label="Leave requests"
                value={data.campus.leaves}
                tint="bg-sky-400/20 text-sky-200 border-sky-300/25"
              />
            </div>
          </div>
        ),
      },
      {
        id: "rhythm",
        label: "Peak Month",
        gradient: "from-[#12163b] via-[#1f2561] to-[#312e81]",
        orbA: "bg-[#f4b700]/25",
        orbB: "bg-indigo-400/25",
        render: () => (
          <div className="flex flex-col">
            <SlideBadge icon={BarChart3} label="Peak Momentum" tone="text-indigo-200" />
            <h3 className="mt-3 font-sans text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {data.busiestMonth ? data.busiestMonth.name : "A Calm Calendar"}
            </h3>
            <p className="mt-1.5 font-sans text-sm text-indigo-100/85">
              {data.busiestDay
                ? `Your peak day was ${formatShortDate(data.busiestDay.date)} with ${data.busiestDay.visits} ${plural(data.busiestDay.visits, "visit", "visits")} and ${data.busiestDay.actions} ${plural(data.busiestDay.actions, "action", "actions")}.`
                : "No standout spike recorded yet — your busiest chapter is still ahead."}
            </p>

            {/* 12-month animated activity rhythm chart */}
            <div className="mt-5 rounded-2xl border border-white/15 bg-white/8 p-4 backdrop-blur-sm">
              <div className="mb-3 flex items-center justify-between text-[11px] font-medium text-white/70">
                <span>{data.year} Monthly Activity Rhythm</span>
                {data.busiestMonth && (
                  <span className="rounded-full bg-[#f4b700]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f9d65c]">
                    Peak: {data.busiestMonth.name}
                  </span>
                )}
              </div>
              <div className="grid h-28 grid-cols-12 items-end gap-1.5 sm:gap-2">
                {monthlyScores.map((m, i) => {
                  const pct =
                    m.score > 0 ? Math.max(12, Math.round((m.score / maxMonthScore) * 100)) : 6;
                  const isPeak = m.score > 0 && m.month === peakMonthShort;
                  return (
                    <div key={m.month} className="flex h-full flex-col items-center justify-end gap-1.5">
                      <div className="flex w-full flex-1 items-end">
                        <motion.div
                          initial={reduceMotion ? false : { height: 0 }}
                          animate={{ height: `${pct}%` }}
                          transition={{ duration: 0.45, delay: i * 0.03, ease: "easeOut" }}
                          title={`${m.month}: score ${m.score}`}
                          className={cn(
                            "w-full rounded-t-md",
                            isPeak
                              ? "bg-gradient-to-t from-[#d99f00] to-[#ffe074] shadow-[0_0_16px_rgba(244,183,0,0.55)]"
                              : m.score > 0
                                ? "bg-indigo-300/60"
                                : "bg-white/12",
                          )}
                        />
                      </div>
                      <span
                        className={cn(
                          "font-mono text-[9px] sm:text-[10px]",
                          isPeak ? "font-bold text-[#f9d65c]" : "text-white/55",
                        )}
                      >
                        {m.month.slice(0, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: "streak",
        label: "Streak",
        gradient: "from-[#2b1208] via-[#6b260c] to-[#9a3412]",
        orbA: "bg-[#f4b700]/30",
        orbB: "bg-orange-400/25",
        render: () => (
          <div className="flex flex-col items-center text-center">
            <SlideBadge icon={Flame} label="Consistency Streak" tone="text-amber-200" />
            <motion.div
              initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 250, damping: 18 }}
              className="mt-5 flex size-36 flex-col items-center justify-center rounded-full border-2 border-[#f4b700]/60 bg-gradient-to-br from-[#f4b700]/25 via-orange-500/20 to-black/20 shadow-[0_0_50px_-8px_rgba(244,183,0,0.5)] sm:size-40"
            >
              <Flame className="size-7 text-[#f4b700]" />
              <span className="mt-1 font-sans text-4xl font-black tabular-nums text-white sm:text-5xl">
                {data.longestStreak}
              </span>
              <span className="font-sans text-[11px] font-semibold tracking-wider text-amber-200 uppercase">
                {plural(data.longestStreak, "Day", "Days")}
              </span>
            </motion.div>

            <h3 className="mt-5 font-sans text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {data.longestStreak >= 14
                ? "Unstoppable Momentum"
                : data.longestStreak >= 5
                  ? "Locked In & Steady"
                  : data.longestStreak > 1
                    ? "Sparking a Streak"
                    : "Ready to Ignite"}
            </h3>

            <p className="mt-2.5 max-w-sm font-sans text-sm leading-relaxed text-amber-100/85">
              {data.longestStreak >= 7
                ? `${data.longestStreak} consecutive active days in a row — that's genuine campus dedication.`
                : data.longestStreak > 1
                  ? `You chained ${data.longestStreak} days back-to-back on SCOT UMS.`
                  : "Every great streak starts with a single active day on the board."}
            </p>
          </div>
        ),
      },
      {
        id: "persona",
        label: "Persona",
        gradient: "from-[#140d33] via-[#26165e] to-[#3b1f7a]",
        orbA: "bg-fuchsia-400/20",
        orbB: "bg-[#f4b700]/25",
        render: () => (
          <div className="flex flex-col items-center text-center">
            <SlideBadge icon={Award} label={`Your ${data.year} Archetype`} tone="text-purple-200" />
            <div
              className={cn(
                "mt-5 w-full rounded-3xl border bg-gradient-to-br p-5 text-center backdrop-blur-md sm:p-6",
                persona.accent,
              )}
            >
              <div className="mx-auto grid size-16 place-items-center rounded-2xl border border-white/25 bg-white/15 text-white shadow-lg">
                <PersonaIcon className="size-8" />
              </div>
              <p className="mt-4 font-sans text-[11px] font-semibold tracking-[0.2em] text-white/75 uppercase">
                {persona.subtitle}
              </p>
              <h3 className="mt-1.5 font-sans text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {persona.title}
              </h3>
              <p className="mx-auto mt-3 max-w-sm font-sans text-sm leading-relaxed text-white/85">
                {persona.body}
              </p>
            </div>
          </div>
        ),
      },
      {
        id: "milestones",
        label: "Milestones",
        gradient: "from-[#061c24] via-[#0c3547] to-[#124e66]",
        orbA: "bg-[#f4b700]/25",
        orbB: "bg-teal-400/20",
        render: () => (
          <div className="flex flex-col">
            <SlideBadge icon={Trophy} label="Trophy Cabinet" tone="text-[#f9d65c]" />
            <h3 className="mt-3 font-sans text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {data.milestones.length > 0
                ? `${data.milestones.length} ${plural(data.milestones.length, "Milestone", "Milestones")} Unlocked`
                : "Your Trophy Shelf Awaits"}
            </h3>
            <p className="mt-1.5 font-sans text-sm text-cyan-100/80">
              {data.milestones.length > 0
                ? "Highlights earned through your campus contributions this year."
                : "Keep logging tasks, bookings, and campus actions to collect badges next year."}
            </p>

            <div className="mt-4 space-y-2.5">
              {data.milestones.length > 0 ? (
                data.milestones.map((milestone, idx) => (
                  <motion.div
                    key={milestone}
                    initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.08 }}
                    className="flex items-center gap-3 rounded-xl border border-[#f4b700]/30 bg-white/10 px-3.5 py-2.5 backdrop-blur-sm"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f4b700]/20 text-[#f4b700]">
                      <Trophy className="size-4" />
                    </span>
                    <span className="font-sans text-sm font-semibold text-white">
                      {milestone}
                    </span>
                  </motion.div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-white/25 bg-white/5 p-5 text-center">
                  <Trophy className="mx-auto size-8 text-[#f4b700]/80" />
                  <p className="mt-2 font-sans text-sm font-semibold text-white">
                    You made it through {data.year} on SCOT UMS
                  </p>
                  <p className="mt-1 font-sans text-xs text-white/70">
                    Next year&apos;s cabinet is wide open for streaks, tasks, and peak months.
                  </p>
                </div>
              )}
            </div>
          </div>
        ),
      },
      {
        id: "summary",
        label: "Summary",
        gradient: "from-[#071b3c] via-[#123266] to-[#1e468a]",
        orbA: "bg-[#f4b700]/30",
        orbB: "bg-blue-400/20",
        render: () => (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <SlideBadge icon={Sparkles} label={`That's a Wrap · ${data.year}`} tone="text-[#f9d65c]" />
              <span className="font-mono text-xs font-bold text-[#f4b700]">SCOT UMS</span>
            </div>

            <div className="mt-4 rounded-2xl border border-[#f4b700]/35 bg-white/10 p-4 backdrop-blur-md sm:p-5">
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <div className="min-w-0">
                  <p className="truncate font-sans text-lg font-extrabold text-white">
                    {firstName}&apos;s {data.year} Recap
                  </p>
                  <p className="truncate font-sans text-xs text-[#f9d65c]">{persona.title}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4b700] text-[#071b3c] shadow">
                  <PersonaIcon className="size-5" />
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2.5 text-left">
                <SummaryCell label="Active Days" value={String(data.totals.activeDays)} />
                <SummaryCell label="Portal Visits" value={String(data.totals.visits)} />
                <SummaryCell label="Actions Done" value={String(data.totals.actions)} />
                <SummaryCell
                  label="Best Streak"
                  value={`${data.longestStreak} ${plural(data.longestStreak, "day", "days")}`}
                />
                <SummaryCell
                  label="Peak Month"
                  value={data.busiestMonth?.name ?? "Steady"}
                />
                <SummaryCell
                  label="Tasks Finished"
                  value={String(data.campus.tasks)}
                />
              </div>
            </div>

            <p className="mt-4 text-center font-sans text-xs leading-relaxed text-blue-100/80">
              Thank you for keeping SCOT Campus thriving throughout {data.year}. See you next December for your {data.year + 1} Recap!
            </p>
          </div>
        ),
      },
    ];
  }, [firstName, recap.data, reduceMotion]);

  const safeIndex = slides.length > 0 ? Math.min(index, slides.length - 1) : 0;
  const isLastSlide = slides.length > 0 && safeIndex === slides.length - 1;
  const slide = slides[safeIndex];

  useEffect(() => {
    if (!open || !playing || slides.length === 0 || isLastSlide) return;
    const id = window.setTimeout(() => {
      setIndex((current) => Math.min(current + 1, slides.length - 1));
    }, SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [open, playing, safeIndex, slides.length, isLastSlide]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((c) => Math.min(c + 1, Math.max(slides.length - 1, 0)));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((c) => Math.max(c - 1, 0));
      } else if (event.key === " ") {
        event.preventDefault();
        setPlaying((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, slides.length, handleClose]);

  return (
    <ModalPortal>
      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-[120] grid items-end justify-items-center bg-[#040c1d]/80 p-0 backdrop-blur-md sm:place-items-center sm:p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${year} Year Recap`}
              onClick={(event) => event.stopPropagation()}
              className={cn(
                "relative flex h-[92dvh] max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-gradient-to-br text-white shadow-[0_32px_90px_-20px_rgba(0,0,0,0.8)] transition-colors duration-500 sm:h-[min(680px,90vh)] sm:max-h-[90vh] sm:max-w-[540px] sm:rounded-3xl",
                slide?.gradient ?? "from-[#071b3c] via-[#123266] to-[#1e468a]",
              )}
              initial={{ y: 36, scale: 0.97, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 24, scale: 0.98, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
            >
              {/* Ambient glow layers */}
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute -top-24 -right-24 size-72 rounded-full blur-3xl transition-colors duration-700",
                  slide?.orbA ?? "bg-[#f4b700]/20",
                )}
              />
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full blur-3xl transition-colors duration-700",
                  slide?.orbB ?? "bg-sky-400/20",
                )}
              />

              <MobileSheetHandle />

              {/* Segmented story progress bar */}
              {slides.length > 0 && (
                <div className="relative z-10 flex shrink-0 gap-1.5 px-4 pt-3 sm:px-6 sm:pt-4">
                  {slides.map((item, idx) => {
                    const done = idx < safeIndex;
                    const active = idx === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setIndex(idx)}
                        aria-label={`Go to slide ${idx + 1}: ${item.label}`}
                        className="group relative h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-white/20"
                      >
                        {done ? (
                          <span className="block h-full w-full rounded-full bg-[#f4b700]" />
                        ) : active ? (
                          <motion.span
                            key={`${safeIndex}-${playing}-${isLastSlide}`}
                            className="block h-full rounded-full bg-[#f4b700]"
                            initial={{ width: isLastSlide ? "100%" : "0%" }}
                            animate={{
                              width: isLastSlide || playing ? "100%" : "35%",
                            }}
                            transition={{
                              duration:
                                !isLastSlide && playing ? SLIDE_MS / 1000 : 0.25,
                              ease: "linear",
                            }}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Header */}
              <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-sans text-[11px] font-semibold tracking-wide text-[#f9d65c]">
                    <Sparkles className="size-3" />
                    {year} Recap
                  </span>
                  {slides.length > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-white/60">
                      {safeIndex + 1} / {slides.length}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {!isLastSlide && slides.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlaying((value) => !value)}
                      className="grid size-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
                      aria-label={playing ? "Pause recap" : "Play recap"}
                    >
                      {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="grid size-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
                    aria-label="Close recap"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable main stage */}
              <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-8 sm:py-5">
                <div className="flex min-h-full flex-col justify-center">
                  {recap.isLoading ? (
                    <div className="flex flex-col items-center py-12 text-center">
                      <div className="grid size-14 animate-pulse place-items-center rounded-2xl bg-white/10 text-[#f4b700]">
                        <Sparkles className="size-7" />
                      </div>
                      <p className="mt-4 font-sans text-sm font-medium text-white/80">
                        Building your {year} campus highlights…
                      </p>
                    </div>
                  ) : recap.isError ? (
                    <div className="rounded-2xl border border-rose-300/30 bg-rose-950/40 p-5 text-center">
                      <p className="font-sans text-sm font-medium text-rose-100">
                        Could not load your {year} recap right now.
                      </p>
                      <button
                        type="button"
                        className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25"
                        onClick={() => void recap.refetch()}
                      >
                        <RotateCcw className="size-3.5" />
                        Try again
                      </button>
                    </div>
                  ) : slide ? (
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={slide.id}
                        initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduceMotion ? undefined : { opacity: 0, y: -14, scale: 0.98 }}
                        transition={{ duration: 0.28, ease: "easeOut" }}
                      >
                        {slide.render()}
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    <p className="text-center font-sans text-sm text-white/75">
                      No recap data available yet for {year}.
                    </p>
                  )}
                </div>
              </div>

              {/* Footer navigation */}
              <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-black/15 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-6 sm:pb-3">
                <button
                  type="button"
                  disabled={safeIndex === 0 || slides.length === 0}
                  onClick={() => setIndex((current) => Math.max(0, current - 1))}
                  className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35 sm:h-9"
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </button>

                {isLastSlide ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIndex(0);
                        setPlaying(true);
                      }}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20 sm:h-9"
                    >
                      <RotateCcw className="size-3.5" />
                      Replay
                    </button>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#f4b700] px-4 text-xs font-bold text-[#071b3c] shadow transition hover:bg-[#ffca2c] sm:h-9"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={slides.length === 0}
                    onClick={() =>
                      setIndex((current) => Math.min(slides.length - 1, current + 1))
                    }
                    className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl bg-[#f4b700] px-4 text-xs font-bold text-[#071b3c] shadow transition hover:bg-[#ffca2c] disabled:opacity-40 sm:h-9"
                  >
                    Next
                    <ChevronRight className="size-4" />
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}

function SlideBadge({
  icon: Icon,
  label,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  tone: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-sans text-[11px] font-semibold tracking-[0.15em] uppercase backdrop-blur-sm",
        tone,
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      {label}
    </span>
  );
}

function GlassMiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 px-2.5 py-2.5 text-center backdrop-blur-sm">
      <p className="font-sans text-lg font-extrabold tabular-nums text-white sm:text-xl">
        {value}
      </p>
      <p className="mt-0.5 truncate font-sans text-[10px] font-medium text-blue-100/75 uppercase">
        {label}
      </p>
    </div>
  );
}

function GlassStatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
      <div className="flex items-center gap-2 text-xs font-medium text-white/75">
        <Icon className="size-3.5 shrink-0 text-[#f4b700]" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-2 font-sans text-2xl font-extrabold tabular-nums text-white sm:text-3xl">
        {value}
      </p>
      <p className="mt-0.5 truncate font-sans text-[11px] text-white/60">{hint}</p>
    </div>
  );
}

function ModuleTile({
  icon: Icon,
  label,
  value,
  tint,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tint: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/12 bg-white/8 p-3 backdrop-blur-sm">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", tint)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-xl font-extrabold tabular-nums text-white">{value}</p>
        <p className="truncate font-sans text-[11px] text-white/70">{label}</p>
      </div>
    </div>
  );
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
      <p className="font-sans text-[10px] font-medium tracking-wider text-white/60 uppercase">
        {label}
      </p>
      <p className="mt-0.5 truncate font-sans text-sm font-bold tabular-nums text-white">
        {value}
      </p>
    </div>
  );
}
