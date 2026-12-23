"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

const DotLottieReact = dynamic(
  () =>
    import("@lottiefiles/dotlottie-react").then((mod) => {
      mod.setWasmUrl("/lottie/dotlottie-player.wasm");
      return mod.DotLottieReact;
    }),
  {
    ssr: false,
    loading: () => <div className="size-full animate-pulse rounded-2xl bg-muted/70" />,
  },
);

export function ComingSoon({
  eyebrow,
  animationSrc,
  icon: Icon,
}: {
  eyebrow: string;
  animationSrc?: string;
  icon?: LucideIcon;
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
          {animationSrc ? (
            <DotLottieReact src={animationSrc} loop autoplay className="relative size-full" />
          ) : Icon ? (
            <div className="relative grid size-full place-items-center">
              <motion.div
                initial={{ scale: 0.92, opacity: 0.85 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 1.6, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
                className="grid size-[clamp(4.5rem,14vh,6.5rem)] place-items-center rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-slate-600/80 dark:bg-slate-800/80"
              >
                <Icon
                  className="size-[clamp(2.25rem,7vh,3.25rem)] text-navy dark:text-gold"
                  strokeWidth={1.5}
                  aria-hidden
                />
              </motion.div>
            </div>
          ) : null}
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
