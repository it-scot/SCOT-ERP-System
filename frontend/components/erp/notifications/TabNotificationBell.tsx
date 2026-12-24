"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

export function TabNotificationBell({
  count,
  collapsed,
  variant = "sidebar",
}: {
  count: number;
  collapsed?: boolean;
  variant?: "sidebar" | "inline";
}) {
  const reduceMotion = useReducedMotion();
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);

  if (variant === "inline") {
    return (
      <motion.span
        initial={{ scale: 0.75, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="relative ml-1 inline-flex items-center gap-1 rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold leading-none text-gold-foreground shadow-sm ring-1 ring-amber-400/60"
        aria-label={`${count} new notification${count === 1 ? "" : "s"}`}
        title={`${count} unread notification${count === 1 ? "" : "s"}`}
      >
        {!reduceMotion && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full bg-gold/60"
            animate={{ scale: [1, 1.35, 1], opacity: [0.55, 0, 0.55] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
        <motion.span
          animate={
            reduceMotion
              ? undefined
              : { rotate: [0, -18, 16, -12, 10, -5, 0] }
          }
          transition={{
            duration: 1.05,
            repeat: Infinity,
            repeatDelay: 1.2,
            ease: "easeInOut",
          }}
          style={{ transformOrigin: "50% 15%" }}
          className="relative inline-flex items-center justify-center"
        >
          <Bell className="size-3 fill-current" />
        </motion.span>
        <span className="relative">{label}</span>
      </motion.span>
    );
  }

  return (
    <motion.span
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn(
        "relative ml-auto inline-flex shrink-0 items-center",
        collapsed && "md:absolute md:top-0.5 md:right-0.5 md:ml-0",
      )}
      aria-label={`${count} new notification${count === 1 ? "" : "s"}`}
      title={`${count} unread notification${count === 1 ? "" : "s"}`}
    >
      {collapsed ? (
        <span className="relative inline-flex items-center justify-center">
          {!reduceMotion && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute -inset-0.5 rounded-full bg-gold/60"
              animate={{ scale: [1, 1.45, 1], opacity: [0.65, 0, 0.65] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          <span className="relative inline-flex min-w-5 items-center justify-center gap-0.5 rounded-full bg-gold px-1 py-0.5 text-[9px] font-bold leading-none text-gold-foreground shadow-sm">
            <motion.span
              animate={
                reduceMotion
                  ? undefined
                  : { rotate: [0, -20, 18, -14, 10, 0] }
              }
              transition={{
                duration: 1.0,
                repeat: Infinity,
                repeatDelay: 1.15,
                ease: "easeInOut",
              }}
              style={{ transformOrigin: "50% 15%" }}
              className="inline-flex"
            >
              <Bell className="size-2.5 fill-current" />
            </motion.span>
            <span>{label}</span>
          </span>
        </span>
      ) : (
        <span className="relative inline-flex items-center gap-1 rounded-full bg-gold/18 px-1.5 py-0.5 ring-1 ring-gold/45">
          {!reduceMotion && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full bg-gold/30"
              animate={{ scale: [1, 1.22, 1], opacity: [0.55, 0, 0.55] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          <motion.span
            animate={
              reduceMotion
                ? undefined
                : { rotate: [0, -18, 16, -12, 10, -5, 0] }
            }
            transition={{
              duration: 1.05,
              repeat: Infinity,
              repeatDelay: 1.15,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "50% 15%" }}
            className="relative grid size-4 place-items-center text-gold"
          >
            <Bell className="size-3.5 fill-gold/25" />
          </motion.span>
          <span className="relative inline-flex min-w-4 items-center justify-center rounded-full bg-gold px-1 py-0.5 text-[10px] font-bold leading-none text-gold-foreground shadow-sm">
            {label}
          </span>
        </span>
      )}
    </motion.span>
  );
}
