"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FlaskConical, Search, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  useDashboardActor,
  useSwitcherActors,
  useSwitcherIdentities,
  type SwitcherIdentity,
} from "@/hooks/use-dashboard-actor";
import { useNotificationSocket } from "@/hooks/use-notification-socket";
import { isPublicRoute } from "@/lib/public-routes";
import { cn } from "@/lib/utils";

export function DashboardSwitcher() {
  const path = usePathname();
  if (isPublicRoute(path)) return null;
  return <DevDashboardSwitcher />;
}

function matchesSearch(identity: SwitcherIdentity, query: string) {
  if (!query) return true;
  const haystack = [
    identity.label,
    identity.subtitle,
    identity.user?.fullName,
    identity.user?.firstName,
    identity.user?.lastName,
    identity.user?.email,
    identity.user?.employeeId,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function DevDashboardSwitcher() {
  const { view, setView } = useDashboardView();
  const { selectActor } = useSwitcherActors();
  const actor = useDashboardActor();
  const identities = useSwitcherIdentities();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  useNotificationSocket(actor.user?.id ?? null);

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () => identities.filter((identity) => matchesSearch(identity, query)),
    [identities, query],
  );
  const admins = filtered.filter((identity) => identity.group === "admin");
  const employees = filtered.filter((identity) => identity.group === "employee");

  const isActive = (identity: SwitcherIdentity) => {
    if (identity.view !== view) return false;
    if (!identity.user) return identity.group === "admin";
    return actor.user?.id === identity.user.id;
  };

  const switchTo = (identity: SwitcherIdentity) => {
    if (identity.user?.id) {
      selectActor(identity.view, identity.user.id);
    }
    setView(identity.view);
    toast.success(`Switched to ${identity.label}`);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="fixed right-3 bottom-12 z-50 sm:right-6 sm:bottom-12">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="mb-3 flex max-h-[min(32rem,75vh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-md backdrop-blur-md dark:border-border dark:bg-card/90"
          >
            <div className="shrink-0 border-b border-slate-200/80 p-3 dark:border-border">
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
                  onClick={() => {
                    setOpen(false);
                    setSearch("");
                  }}
                  className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                  aria-label="Close switcher"
                >
                  <X className="size-4" />
                </button>
              </div>
              <label className="relative block">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, email, or staff ID"
                  className="h-9 w-full rounded-lg border border-slate-200/80 bg-white/90 pr-3 pl-8 font-sans text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-ring dark:border-border dark:bg-card dark:text-slate-200 dark:placeholder:text-slate-500"
                />
              </label>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {admins.length > 0 && (
                <section className="space-y-1.5">
                  <p className="px-1 font-sans text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    Administrators
                  </p>
                  <div className="grid gap-1.5">
                    {admins.map((identity) => (
                      <SwitcherOption
                        key={identity.key}
                        identity={identity}
                        active={isActive(identity)}
                        onSelect={switchTo}
                      />
                    ))}
                  </div>
                </section>
              )}

              {employees.length > 0 && (
                <section className="space-y-1.5">
                  <p className="px-1 font-sans text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    Employees
                    <span className="ml-1 font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
                      ({employees.length})
                    </span>
                  </p>
                  <div className="grid gap-1.5">
                    {employees.map((identity) => (
                      <SwitcherOption
                        key={identity.key}
                        identity={identity}
                        active={isActive(identity)}
                        onSelect={switchTo}
                      />
                    ))}
                  </div>
                </section>
              )}

              {filtered.length === 0 && (
                <p className="px-1 py-6 text-center font-sans text-sm text-slate-500 dark:text-slate-400">
                  No matches for “{search.trim()}”
                </p>
              )}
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
        <span className="hidden sm:inline">{actor.switcherShortLabel}</span>
        <span className="sm:hidden">View</span>
      </button>
    </div>
  );
}

function SwitcherOption({
  identity,
  active,
  onSelect,
}: {
  identity: SwitcherIdentity;
  active: boolean;
  onSelect: (identity: SwitcherIdentity) => void;
}) {
  const unavailable = identity.group === "employee" && !identity.user;
  return (
    <button
      type="button"
      disabled={unavailable}
      onClick={() => onSelect(identity)}
      className={cn(
        "rounded-xl border px-3 py-2 text-left text-sm transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100",
        active
          ? "border-gold bg-navy text-navy-foreground"
          : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-muted dark:border-border dark:bg-card dark:text-slate-300",
      )}
    >
      <span className="block font-medium">{identity.label}</span>
      <span
        className={cn(
          "block text-xs",
          active ? "opacity-70" : "text-slate-500 dark:text-slate-400",
        )}
      >
        {identity.subtitle}
        {unavailable ? " · not found" : ""}
      </span>
    </button>
  );
}
