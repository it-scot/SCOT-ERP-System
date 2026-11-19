"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";

const DotLottieReact = dynamic(
  () => import("@lottiefiles/dotlottie-react").then((mod) => mod.DotLottieReact),
  {
    ssr: false,
    loading: () => <div className="size-full animate-pulse rounded-2xl bg-muted/70" />,
  },
);

export function ComingSoon({
  eyebrow,
  animationSrc,
}: {
  eyebrow: string;
  animationSrc: string;
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] w-full max-w-2xl items-center justify-center px-1">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="w-full rounded-2xl border border-slate-200/80 bg-white/90 px-6 py-6 text-center shadow-sm backdrop-blur-md sm:px-12 sm:py-[clamp(1.5rem,3vh,3.5rem)] dark:border-slate-700/80 dark:bg-slate-900/75"
        aria-labelledby="coming-soon-title"
      >
        <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
          {eyebrow}
        </p>
        <div className="relative mx-auto mt-3 h-[clamp(8.5rem,30vh,16rem)] w-full max-w-[16rem]">
          <div
            className="absolute inset-8 rounded-full bg-gold/20 blur-2xl dark:bg-gold/15"
            aria-hidden
          />
          <DotLottieReact src={animationSrc} loop autoplay className="relative size-full" />
        </div>
        <h1
          id="coming-soon-title"
          className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100"
        >
          Coming Soon
        </h1>
        <p className="mx-auto mt-3 max-w-md font-sans text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          This feature is currently under development and will be released soon.
        </p>
        <span className="mt-6 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Under development
        </span>
      </motion.section>
    </div>
  );
}
