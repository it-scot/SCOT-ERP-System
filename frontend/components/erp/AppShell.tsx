"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Armchair,
  BarChart3,
  Boxes,
  CalendarCheck,
  CalendarDays,
  ChevronsLeft,
  ClipboardCheck,
  ClipboardList,
  ListTodo,
  Clock,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Moon,
  Package,
  Search,
  Settings,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useTheme } from "@/components/erp/ThemeProvider";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useHodPendingLeaves } from "@/hooks/use-leave";
import { NotificationBell } from "@/components/erp/notifications/NotificationBell";
import { isAdminDashboard, isStaffDashboard, type DashboardView } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

const extra = [
  { label: "Academics", icon: GraduationCap },
  { label: "Leave Calendar", icon: CalendarDays },
  { label: "Inventory", icon: Boxes },
];

function navFor(view: DashboardView, options?: { hasTeam?: boolean }) {
  const staff = { to: "/staff", label: "Staff Directory", icon: Users };
  const manage = { to: "/staff", label: "Staff Management", icon: Users };
  const overview = { to: "/", label: "Overview", icon: LayoutDashboard };
  const profile = { to: "/profile", label: "My Profile", icon: UserRound };
  const attendance = { to: "/attendance", label: "My Attendance", icon: Clock };
  const myLeaves = { to: "/leaves", label: "My Leaves", icon: CalendarCheck };
  const leaveApprovals = { to: "/leaves/approvals", label: "Leave Approvals", icon: ClipboardCheck };
  const staffAttendance = { to: "/attendance", label: "Attendance", icon: Clock };
  const helpdesk = { to: "/helpdesk", label: "Helpdesk", icon: LifeBuoy };
  const workLog = { to: "/work-log", label: "Work log", icon: ClipboardList };
  const reports = { to: "/reports", label: "Reports", icon: BarChart3 };
  const itAssets = { to: "/assets", label: "IT Assets", icon: Boxes };
  const nonItAssets = { to: "/inventory", label: "Non-IT Assets", icon: Armchair };
  const myAssets = { to: "/my-assets", label: "My Assets", icon: Package };
  const myTasks = { to: "/tasks", label: "My Tasks", icon: ListTodo };
  const teamTasks = { to: "/tasks", label: "Team Tasks", icon: ListTodo };
  const settings = { to: "/settings", label: "Settings", icon: Settings };

  if (view === "HR") return [overview, manage, leaveApprovals, staffAttendance, settings, helpdesk];
  if (view === "DI") return [overview, helpdesk, itAssets, workLog, reports, manage, staffAttendance, settings];
  // Admin & Logistics has no Settings sections yet — omit the nav item
  if (view === "ADMIN_LOGISTICS") return [overview, manage, staffAttendance, nonItAssets, reports, helpdesk];
  const staffNav = [overview, profile, attendance, myLeaves];
  if (view === "HOD") staffNav.push(teamTasks);
  else staffNav.push(myTasks);
  staffNav.push(myAssets);
  if (view === "HOD" || options?.hasTeam) staffNav.push(leaveApprovals);
  staffNav.push(staff, helpdesk);
  return staffNav;
}

function IdentityAvatar({
  initials,
  name,
  title,
}: {
  initials: string;
  name: string;
  title: string;
}) {
  return (
    <>
      <div className="relative">
        <div className="grid size-9 place-items-center rounded-full bg-gradient-navy text-xs font-semibold text-navy-foreground">
          {initials}
        </div>
        <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-card bg-success" />
      </div>
      <div className="hidden leading-tight md:block">
        <div className="text-sm font-medium">{name}</div>
        <div className="text-[11px] text-muted-foreground">{title}</div>
      </div>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { toggle: toggleTheme } = useTheme();
  const path = usePathname();
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const staffDashboard = isStaffDashboard(view);
  const hodPending = useHodPendingLeaves(staffDashboard ? actor.user?.id ?? null : null);
  const hasTeam = (hodPending.data?.subordinateCount ?? 0) > 0;
  const nav = navFor(view, { hasTeam });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [path, view]);

  useEffect(() => {
    if (!ready) return;
    if (path === "/profile" && !isStaffDashboard(view)) {
      router.replace("/");
    }
    if (path === "/settings" && !isAdminDashboard(view)) {
      router.replace("/");
    }
    if ((path === "/work-log" || path.startsWith("/assets")) && view !== "DI") {
      router.replace("/");
    }
    if (path === "/reports" && view !== "DI" && view !== "ADMIN_LOGISTICS") {
      router.replace("/");
    }
    if (path.startsWith("/inventory") && view !== "ADMIN_LOGISTICS") {
      router.replace("/");
    }
    if (path === "/admin" || path.startsWith("/admin/")) {
      router.replace("/");
    }
    if (path.startsWith("/my-assets") && !isStaffDashboard(view)) {
      router.replace("/");
    }
    if (path.startsWith("/tasks") && !isStaffDashboard(view)) {
      router.replace("/");
    }
    if (path === "/leaves/approvals") {
      if (!isStaffDashboard(view) && view !== "HR") router.replace("/");
    } else if ((path === "/leaves" || path.startsWith("/leaves/")) && !isStaffDashboard(view)) {
      router.replace("/");
    }
  }, [path, ready, router, view]);

  const labelClass = collapsed ? "md:hidden" : undefined;

  return (
    <div className="flex min-h-screen w-full">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm md:hidden dark:bg-black/60"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-screen w-[248px] shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width,transform] duration-300 md:sticky md:top-0 md:z-auto",
          collapsed && "md:w-[72px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex h-16 items-center gap-3 px-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold font-bold text-gold-foreground">
            S
          </div>
          <div className={cn("leading-tight whitespace-nowrap", labelClass)}>
            <div className="text-sm font-semibold text-sidebar-accent-foreground">SCOT Campus</div>
            <div className="text-[11px] opacity-60">Enterprise ERP</div>
          </div>
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3">
          <p className={cn("px-3 pb-2 text-[10px] font-semibold tracking-widest uppercase opacity-40", labelClass)}>
            Workspace
          </p>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute top-4 right-3 grid size-8 place-items-center rounded-lg hover:bg-sidebar-accent md:hidden"
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
          {nav.map((n) => {
            const active =
              path === n.to ||
              (n.to === "/assets" && path.startsWith("/assets")) ||
              (n.to === "/inventory" && path.startsWith("/inventory")) ||
              (n.to === "/my-assets" && path.startsWith("/my-assets")) ||
              (n.to === "/tasks" && path.startsWith("/tasks"));
            return (
              <Link
                key={n.to}
                href={n.to}
                className={cn(
                  "relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                {active && <span className="absolute top-2 -left-3 h-6 w-1 rounded-r-full bg-gold" />}
                <n.icon className="size-[18px] shrink-0" />
                <span className={cn("whitespace-nowrap", labelClass)}>{n.label}</span>
              </Link>
            );
          })}
          <p className={cn("px-3 pt-6 pb-2 text-[10px] font-semibold tracking-widest uppercase opacity-40", labelClass)}>
            Modules
          </p>
          <div className={cn("my-4 border-t border-sidebar-border", collapsed ? "hidden md:block" : "hidden")} />
          {extra.map((n) => (
            <button
              key={n.label}
              className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm opacity-70 hover:bg-sidebar-accent"
            >
              <n.icon className="size-[18px] shrink-0" />
              <span className={cn("whitespace-nowrap", labelClass)}>{n.label}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="m-3 hidden h-10 items-center gap-3 rounded-lg px-3 text-sm hover:bg-sidebar-accent md:flex"
          aria-label="Toggle sidebar"
        >
          <span className={cn("transition-transform duration-300", collapsed && "rotate-180")}>
            <ChevronsLeft className="size-[18px]" />
          </span>
          <span className={labelClass}>Collapse</span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 sm:gap-4 sm:px-6">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-lg hover:bg-muted md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="relative min-w-0 max-w-md flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="global-search"
              placeholder="Search employees, assets, tickets…"
              className="h-9 w-full rounded-lg border bg-muted/60 pr-16 pl-9 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
            <kbd className="absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
              Ctrl K
            </kbd>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="relative flex h-8 w-14 items-center rounded-full border bg-muted px-1"
            >
              <span className="grid size-6 place-items-center rounded-full bg-card shadow-sm transition-[margin] duration-300 dark:ml-auto">
                <Sun className="size-3.5 text-pending dark:hidden" />
                <Moon className="hidden size-3.5 dark:block" />
              </span>
            </button>
            <NotificationBell userId={actor.user?.id ?? null} />
            {staffDashboard ? (
              <Link href="/profile" className="flex items-center gap-2.5 border-l pl-3">
                <IdentityAvatar
                  initials={actor.initials}
                  name={actor.displayName || "Staff"}
                  title={actor.title}
                />
              </Link>
            ) : (
              <div className="flex items-center gap-2.5 border-l pl-3">
                <IdentityAvatar
                  initials={actor.initials}
                  name={actor.workspace.shortLabel}
                  title={actor.displayName || actor.workspace.eyebrow}
                />
              </div>
            )}
          </div>
        </header>
        <main className="flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">{eyebrow}</p>
        <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
      </div>
      {children}
    </div>
  );
}
