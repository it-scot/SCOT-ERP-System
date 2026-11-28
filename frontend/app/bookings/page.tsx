import type { Metadata } from "next";
import { CalendarRange } from "lucide-react";

export const metadata: Metadata = {
  title: "Bookings",
  description: "Campus room and facility bookings are under development.",
};

export default function BookingsPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] w-full max-w-2xl items-center justify-center px-1">
      <section
        className="w-full rounded-2xl border border-slate-200/80 bg-white/90 px-6 py-10 text-center shadow-sm backdrop-blur-md sm:px-12 dark:border-slate-700/80 dark:bg-slate-900/75"
        aria-labelledby="bookings-placeholder-title"
      >
        <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
          Bookings
        </p>
        <div className="mx-auto mt-6 grid size-20 place-items-center rounded-2xl bg-navy text-gold shadow-sm dark:bg-slate-800">
          <CalendarRange className="size-9" aria-hidden />
        </div>
        <h1
          id="bookings-placeholder-title"
          className="mt-6 font-sans text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100"
        >
          Coming Soon
        </h1>
        <p className="mx-auto mt-3 max-w-md font-sans text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Classroom and facility bookings are being rebuilt. This page is a placeholder.
        </p>
        <span className="mt-6 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Under development
        </span>
      </section>
    </div>
  );
}
