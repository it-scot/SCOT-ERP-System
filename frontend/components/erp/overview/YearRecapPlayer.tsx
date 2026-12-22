"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useActivityRecap } from "@/hooks/use-activity";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import type { ActivityKind } from "@/lib/activity";

const SLIDE_MS = 4600;

const FAVORITE_JOKES: Record<ActivityKind, { title: string; body: string }> = {
  visit: {
    title: "Professional visitor",
    body: "You opened the ERP so often it started saving you a seat.",
  },
  leave: {
    title: "Leave legend",
    body: "HR saw your name so much they almost sent a fruit basket.",
  },
  ticket: {
    title: "Helpdesk celebrity",
    body: "DI knows your tickets by heart. Please stop teaching the printer new tricks.",
  },
  booking: {
    title: "Room collector",
    body: "If classrooms had loyalty points, you would already own Building 01.",
  },
  task: {
    title: "Task ninja",
    body: "Work appeared. You finished it. Somewhere a HOD smiled and pretended not to.",
  },
  other: {
    title: "Chaos coordinator",
    body: "You clicked things the rest of us still cannot find in the sidebar.",
  },
  mixed: {
    title: "Campus multitool",
    body: "Leave, tickets, bookings, tasks — you did a bit of everything and made it look easy.",
  },
};

function funnyCount(value: number, one: string, many: string) {
  return value === 1 ? one : many.replace("{n}", String(value));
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
  const recap = useActivityRecap(actor.user?.id ?? null, year, open);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const firstName = actor.firstName || "legend";

  const slides = useMemo(() => {
    const data = recap.data;
    if (!data) return [];
    const favorite = FAVORITE_JOKES[data.favoriteKind];
    const quietYear = data.totals.activeDays === 0;
    return [
      {
        emoji: "🎬",
        kicker: "Lights, camera, campus",
        title: `${firstName}'s ${data.year} blooper reel`,
        body: quietYear
          ? "The ERP waited all year. This recap is mostly dramatic silence. Cute, though."
          : "No red carpet. Just you, the ERP, and a frankly unreasonable number of clicks.",
      },
      {
        emoji: "📅",
        kicker: "Attendance, but make it digital",
        title: funnyCount(
          data.totals.activeDays,
          "1 heroic appearance",
          "{n} days of showing up",
        ),
        body: funnyCount(
          data.totals.visits,
          "One visit. The graph is shy, but it noticed.",
          "{n} visits. The contribution squares are tired and impressed.",
        ),
      },
      {
        emoji: "🖱️",
        kicker: "Clicks with consequences",
        title: funnyCount(
          data.totals.actions,
          "1 action. Quality over quantity.",
          "{n} things actually got done",
        ),
        body: "Leave, tickets, bookings, tasks… the ERP kept receipts. We brought popcorn.",
      },
      {
        emoji: "🔥",
        kicker: "Streak watch",
        title:
          data.longestStreak > 1
            ? `${data.longestStreak}-day hot streak`
            : "Streak still loading…",
        body:
          data.longestStreak > 6
            ? "That is not a streak. That is a personality. Please drink water."
            : data.longestStreak > 1
              ? "A few days in a row. The graph did a little dance."
              : "Every legend starts with one square. Yours can still become a saga.",
      },
      {
        emoji: "🏆",
        kicker: "Main character month",
        title: data.busiestMonth?.name ?? "A suspiciously peaceful year",
        body: data.busiestDay
          ? `${data.busiestDay.date} was the chaos peak: ${data.busiestDay.visits} visit${data.busiestDay.visits === 1 ? "" : "s"} and ${data.busiestDay.actions} action${data.busiestDay.actions === 1 ? "" : "s"}. Somebody hide the snacks.`
          : "No peak day yet. The sequel writes itself the next time you log in.",
      },
      {
        emoji: "🎭",
        kicker: "Your signature move",
        title: favorite.title,
        body: favorite.body,
      },
      {
        emoji: "🏫",
        kicker: "Campus gossip, but official",
        title: funnyCount(
          data.campus.tasks,
          "1 task finished. Tiny trophy.",
          "{n} tasks finished. Show-off.",
        ),
        body: `${data.campus.leaves} leave request${data.campus.leaves === 1 ? "" : "s"} · ${data.campus.tickets} ticket${data.campus.tickets === 1 ? "" : "s"} · ${data.campus.bookings} booking${data.campus.bookings === 1 ? "" : "s"}. HR, DI, and Admin all felt that.`,
      },
      {
        emoji: "🥳",
        kicker: "Trophy cabinet",
        title: data.milestones[0] ?? "You survived the year. That counts.",
        body:
          data.milestones.slice(1).join(" · ") ||
          "No extra trophies yet. Next year we expect drama, snacks, and darker squares.",
      },
      {
        emoji: "👏",
        kicker: "Roll credits",
        title: `That's a wrap, ${firstName}`,
        body: "Thank you for keeping SCOT Campus running. Same time next year. Bring better jokes.",
      },
    ];
  }, [firstName, recap.data]);

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setPlaying(true);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !playing || slides.length === 0) return;
    const id = window.setTimeout(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [open, playing, index, slides.length]);

  const slide = slides[index];

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[120] flex items-end bg-navy/70 p-0 backdrop-blur-md sm:items-center sm:justify-center sm:p-6 dark:bg-black/80"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${year} year recap`}
            className="relative flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-navy text-white shadow-2xl sm:h-[min(640px,90vh)] sm:max-w-3xl sm:rounded-2xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
          >
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-white/30 sm:hidden" />
            <div className="flex items-center justify-between px-4 py-3 sm:px-6">
              <p className="font-sans text-xs font-medium tracking-wide text-gold">
                Campus blooper reel
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((value) => !value)}
                  className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                  aria-label={playing ? "Pause recap" : "Play recap"}
                >
                  {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                  aria-label="Close recap"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="h-1 bg-white/10">
              <motion.div
                key={`${index}-${playing}`}
                className="h-full bg-gold"
                initial={{ width: `${(index / Math.max(slides.length, 1)) * 100}%` }}
                animate={{
                  width: `${((index + (playing ? 1 : 0)) / Math.max(slides.length, 1)) * 100}%`,
                }}
                transition={{ duration: playing ? SLIDE_MS / 1000 : 0.2, ease: "linear" }}
              />
            </div>
            <div className="relative flex flex-1 flex-col justify-center overflow-hidden px-6 py-8 sm:px-12">
              {recap.isLoading ? (
                <p className="font-sans text-sm text-white/70">Cue the dramatic music…</p>
              ) : recap.isError ? (
                <div>
                  <p className="font-sans text-sm text-rose-200">The recap tripped on the red carpet.</p>
                  <button
                    type="button"
                    className="mt-3 text-sm underline"
                    onClick={() => void recap.refetch()}
                  >
                    Retry
                  </button>
                </div>
              ) : slide ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${slide.title}-${index}`}
                    initial={{ opacity: 0, y: 24, rotate: -1.5, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -16, rotate: 1.5, scale: 0.98 }}
                    transition={{ type: "spring", stiffness: 280, damping: 22 }}
                  >
                    <motion.p
                      className="text-5xl sm:text-6xl"
                      initial={{ scale: 0.4, rotate: -18 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 320, damping: 14 }}
                    >
                      {slide.emoji}
                    </motion.p>
                    <p className="mt-4 font-sans text-xs font-semibold uppercase tracking-[0.2em] text-gold">
                      {slide.kicker}
                    </p>
                    <h3 className="mt-3 font-sans text-3xl font-bold tracking-tight sm:text-5xl">
                      {slide.title}
                    </h3>
                    <p className="mt-4 max-w-xl font-sans text-sm text-white/80 sm:text-base">
                      {slide.body}
                    </p>
                  </motion.div>
                </AnimatePresence>
              ) : (
                <p className="font-sans text-sm text-white/70">No recap yet. The sequel is unwritten.</p>
              )}
            </div>
            <div className="flex justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
              <button
                type="button"
                className="rounded-full px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                onClick={() =>
                  setIndex((current) => (current - 1 + slides.length) % Math.max(slides.length, 1))
                }
              >
                Previous
              </button>
              <button
                type="button"
                className="rounded-full px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                onClick={() => setIndex((current) => (current + 1) % Math.max(slides.length, 1))}
              >
                Next
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
