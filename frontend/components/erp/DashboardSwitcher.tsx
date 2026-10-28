"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FlaskConical, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useSwitcherIdentities } from "@/hooks/use-dashboard-actor";
import { DASHBOARD_WORKSPACES, type DashboardView } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

export function DashboardSwitcher() {
  const { view, setView } = useDashboardView();
  const identities = useSwitcherIdentities();
  const [open, setOpen] = useState(false);

  const switchTo = (next: DashboardView) => {
    if (next === view) return;
    setView(next);
    toast.success(`Switched to ${DASHBOARD_WORKSPACES[next].label}`);
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="mb-3 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-md backdrop-blur-md dark:border-border dark:bg-card/90"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <div>
                <p className="font-sans text-[10px] font-semibold tracking-widest text-amber-700 uppercase dark:text-amber-400">
                  Dev only
                </p>
                <p className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Dashboard switcher
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                aria-label="Close switcher"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="grid gap-1.5">
              {identities.map((identity) => {
                const active = identity.view === view;
                return (
                  <button
                    key={identity.view}
                    type="button"
                    onClick={() => switchTo(identity.view)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left text-sm transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]",
                      active
                        ? "border-gold bg-navy text-navy-foreground"
                        : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-muted dark:border-border dark:bg-card dark:text-slate-300",
                    )}
                  >
                    <span className="block font-medium">{identity.workspace.label}</span>
                    <span className={cn("block text-xs", active ? "opacity-70" : "text-slate-500 dark:text-slate-400")}>
                      {identity.name || identity.workspace.email}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border border-gold bg-navy px-4 py-2.5 text-sm font-medium text-navy-foreground shadow-md transition-transform hover:scale-[1.04] active:scale-[0.96]"
        aria-expanded={open}
        aria-label="Open dashboard switcher"
      >
        <FlaskConical className="size-4 text-gold" />
        <span className="hidden sm:inline">{DASHBOARD_WORKSPACES[view].shortLabel}</span>
        <span className="sm:hidden">View</span>
      </button>
    </div>
  );
}
