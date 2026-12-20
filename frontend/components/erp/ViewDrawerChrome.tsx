"use client";

import { AnimatePresence, motion, type Transition } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Shared spring for slide-in / slide-out view drawers. */
export const VIEW_DRAWER_SPRING: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 34,
};

/** Shared fade for drawer backdrops. */
export const VIEW_DRAWER_FADE: Transition = {
  duration: 0.18,
  ease: "easeOut",
};

/**
 * Backdrop + sliding panel with enter/exit animations.
 * Portaled into `document.body` so ancestor transforms/animations/backdrop-filters
 * (e.g. `.page-stage > *`) cannot trap `position: fixed`.
 * Keep this component mounted and toggle `open` so exit animations can play.
 */
export function ViewDrawerChrome({
  open,
  onClose,
  children,
  panelClassName,
  backdropClassName,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  panelClassName?: string;
  backdropClassName?: string;
  labelledBy?: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            key="view-drawer-backdrop"
            type="button"
            aria-label="Close drawer"
            className={cn(
              "fixed inset-0 z-[70] h-full w-full bg-navy/40 backdrop-blur-sm dark:bg-black/60",
              backdropClassName,
            )}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={VIEW_DRAWER_FADE}
            onClick={onClose}
          />
          <motion.aside
            key="view-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={VIEW_DRAWER_SPRING}
            className={cn(
              "fixed inset-y-0 right-0 z-[75] flex h-dvh max-h-dvh w-full flex-col bg-card shadow-2xl sm:border-l sm:border-slate-200/80 dark:sm:border-border",
              panelClassName,
            )}
          >
            {children}
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
