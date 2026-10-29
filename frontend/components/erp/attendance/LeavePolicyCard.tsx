"use client";

import { motion } from "framer-motion";

export function LeavePolicyCard({ text, loading }: { text?: string; loading?: boolean }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
    >
      <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Leave policy
      </h2>
      <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
        Published by HR. This text is not hardcoded — it is stored in system settings.
      </p>
      {loading ? (
        <div className="mt-4 h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-muted" />
      ) : (
        <div className="mt-4 max-h-[420px] overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-border dark:bg-muted/30">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {text?.trim() || "Leave policy has not been published yet."}
          </pre>
        </div>
      )}
    </motion.section>
  );
}
