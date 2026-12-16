"use client";

import { motion } from "framer-motion";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

export function TabNotificationBell({
  count,
  collapsed,
}: {
  count: number;
  collapsed?: boolean;
}) {
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);

  return (
    <motion.span
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn(
        "relative ml-auto inline-flex items-center",
        collapsed && "md:absolute md:top-1 md:right-1 md:ml-0",
      )}
      aria-label={`${count} new notification${count === 1 ? "" : "s"}`}
    >
      <motion.span
        animate={{ rotate: [0, -16, 14, -10, 8, 0] }}
        transition={{ duration: 1.15, repeat: Infinity, repeatDelay: 2.4, ease: "easeInOut" }}
        className="grid size-5 place-items-center text-gold"
      >
        <Bell className="size-3.5" />
      </motion.span>
      <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-gold px-1 py-0.5 text-[9px] font-bold leading-none text-gold-foreground shadow-sm">
        {label}
      </span>
    </motion.span>
  );
}
