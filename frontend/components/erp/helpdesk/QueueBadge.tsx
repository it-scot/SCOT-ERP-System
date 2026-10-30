"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function QueueBadge({
  queueNumber,
  size = "md",
  className,
}: {
  queueNumber: number | null | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  if (queueNumber == null) return null;
  return (
    <motion.span
      key={queueNumber}
      initial={{ scale: 0.86, opacity: 0.55 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className={cn(
        "inline-flex items-center rounded-full border border-gold/40 bg-gold/15 font-mono font-semibold text-navy dark:border-gold/50 dark:bg-gold/20 dark:text-gold",
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs",
        className,
      )}
    >
      #{queueNumber}
    </motion.span>
  );
}
