"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Armchair,
  BarChart3,
  BookOpenCheck,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ChevronsLeft,
  ClipboardCheck,
  ClipboardList,
  FileStack,
  Inbox,
  ListTodo,
  Clock,
  LayoutDashboard,
  LayoutGrid,
  Library,
  LifeBuoy,
  LineChart,
  Menu,
  Moon,
  Package,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  UserPlus,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { themeForPath } from "@/lib/page-theme";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useTheme } from "@/components/erp/ThemeProvider";
import { ActivityVisitTracker } from "@/components/erp/overview/ActivityVisitTracker";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useHodPendingLeaves } from "@/hooks/use-leave";
import { NotificationBell } from "@/components/erp/notifications/NotificationBell";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { AnnualLeaveReminderModal } from "@/components/erp/leave/AnnualLeaveReminderModal";
import { NewEmployeeWelcomeModal } from "@/components/erp/onboarding/NewEmployeeWelcomeModal";
import { SidebarCatMascot } from "@/components/erp/SidebarCatMascot";
import { useNotificationSocket } from "@/hooks/use-notification-socket";
import { useTabNotificationBells } from "@/hooks/use-tab-notification-bells";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  canAccessBookings,
  canAccessRecruitment,
  canAccessEmployeeSelfService,
  canAccessLeaveApprovals,
  canManageCampusHolidays,
  canManageClassrooms,
  canSeeEvaluation,
  canSeeRequests,
  hasSettingsSections,
  isLibrarianUser,
  isStaffDashboard,
  type DashboardView,
} from "@/lib/dashboard-view";
import { isPublicRoute } from "@/lib/public-routes";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  external?: boolean;
};

const MOBILE_MENU_EASE = [0.32, 0.72, 0, 1] as const;
const MOBILE_MENU_DURATION = 0.28;

function withComingSoon(items: NavItem[], view: DashboardView): NavItem[] {
  const evaluation: NavItem = { to: "/evaluation", label: "Evaluation", icon: LineChart };
  const library: NavItem = { to: "/library", label: "Library", icon: Library };
  if (canSeeEvaluation(view)) return [...items, evaluation, library];
  return [...items, library];
}

function navFor(
  view: DashboardView,
  options?: { hasTeam?: boolean; isFinanceHod?: boolean; isLibrarian?: boolean },
): NavItem[] {
  const staff = { to: "/staff", label: "Staff Directory", icon: Users };
  const manage = { to: "/staff", label: "Staff Management", icon: Users };
  const overview = { to: "/", label: "Overview", icon: LayoutDashboard };
  const profile = { to: "/profile", label: "My Profile", icon: UserRound };
  const attendance = { to: "/attendance", label: "My Attendance", icon: Clock };
  const myWorkspace: NavItem = {
    to: "/workspace",
    label: "My Workspace",
    icon: LayoutGrid,
  };
  const myLeaves = { to: "/leaves", label: "My Leaves", icon: CalendarCheck };
  const leaveApprovals = { to: "/leaves/approvals", label: "Leave Approvals", icon: ClipboardCheck };
  const leaveRegister = { to: "/leaves/approvals", label: "Leave", icon: ClipboardCheck };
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
  const policies = { to: "/policies", label: "Policies", icon: FileStack };
  const holidays = { to: "/holidays", label: "Holidays", icon: CalendarDays };
  const recruitment = { to: "/recruitment", label: "Onboarding/Offboarding", icon: UserPlus };
  const approvals = {
    to: "/approvals",
    label: "Approvals",
    icon: ClipboardCheck,
  };
  const procurement = { to: "/procurement", label: "Procurement", icon: ShoppingCart };
  const bookings: NavItem = {
    to: "/bookings",
    label: "Bookings",
    icon: CalendarRange,
  };
  const classroomsNav: NavItem = {
    to: "/classrooms",
    label: "Classrooms",
    icon: Building2,
  };
  const evaluation: NavItem = { to: "/evaluation", label: "Evaluation", icon: LineChart };
  const library: NavItem = { to: "/library", label: "Library", icon: Library };
  const manageLibrary: NavItem = {
    to: "/library/manage",
    label: "Manage Library",
    icon: BookOpenCheck,
  };
  const requests: NavItem = { to: "/requests", label: "Requests", icon: Inbox };

  if (view === "HR") {
    return [
      overview,
      manage,
      recruitment,
      leaveRegister,
      staffAttendance,
      holidays,
      helpdesk,
      bookings,
      policies,
      requests,
      evaluation,
      library,
      settings,
    ];
  }

  if (view === "DI") {
    return [
      overview,
      helpdesk,
      recruitment,
      itAssets,
      approvals,
      bookings,
      classroomsNav,
      workLog,
      reports,
      manage,
      policies,
      staffAttendance,
      holidays,
      requests,
      evaluation,
      library,
      settings,
    ];
  }

  if (view === "ADMIN_LOGISTICS") {
    // Staff Directory is view-only; no Settings (empty for this role); Attendance is HR/DI only
    return [
      overview,
      staff,
      recruitment,
      nonItAssets,
      approvals,
      bookings,
      classroomsNav,
      reports,
      helpdesk,
      policies,
      requests,
      evaluation,
      library,
    ];
  }

  if (view === "EMPLOYEE") {
    // My Assets lives under My Profile → Assets (not a sidebar item).
    // Leave Approvals only when this staff member has direct reports.
    return [
      overview,
      attendance,
      myWorkspace,
      myLeaves,
      myTasks,
      ...(options?.hasTeam ? [leaveApprovals] : []),
      ...(options?.isFinanceHod ? [procurement] : []),
      staff,
      helpdesk,
      bookings,
      policies,
      requests,
      evaluation,
      library,
      ...(options?.isLibrarian ? [manageLibrary] : []),
      profile,
    ];
  }

  if (view === "COO") {
    // Leave for direct reports lives under Approvals → Leave (not a separate nav item).
    return withComingSoon(
      [
        overview,
        approvals,
        recruitment,
        policies,
        staff,
        profile,
        attendance,
        myWorkspace,
        myLeaves,
        myTasks,
        myAssets,
        helpdesk,
        bookings,
        requests,
      ],
      view,
    );
  }

  // HOD — Overview first, My Profile last; My Assets is under Profile → Assets
  // Procurement only for Finance HOD
  return [
    overview,
    attendance,
    myWorkspace,
    myLeaves,
    teamTasks,
    leaveApprovals,
    recruitment,
    staff,
    helpdesk,
    bookings,
    policies,
    ...(options?.isFinanceHod ? [procurement] : []),
    requests,
    evaluation,
    library,
    ...(options?.isLibrarian ? [manageLibrary] : []),
    profile,
  ];
}

function IdentityAvatar({
  initials,
  name,
  title,
  imageUrl,
}: {
  initials: string;
  name: string;
  title: string;
  imageUrl?: string | null;
}) {
  const src = imageUrl?.trim() || "";
  const isInlineSrc = src.startsWith("data:") || src.startsWith("blob:");

  return (
    <>
      <div className="relative shrink-0">
        <div className="relative grid size-9 place-items-center overflow-hidden rounded-full bg-gradient-navy text-xs font-semibold text-navy-foreground ring-1 ring-border/60 dark:ring-border">
          {src ? (
            isInlineSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt={name}
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                className="size-9 object-cover"
              />
            ) : (
              <Image
                src={src}
                alt={name}
                width={36}
                height={36}
                className="size-9 object-cover"
                unoptimized
              />
            )
          ) : (
            initials
          )}
        </div>
        <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-card bg-success" />
      </div>
      <div className="hidden min-w-0 leading-tight md:block">
        <div className="truncate text-sm font-medium">{name}</div>
        <div className="truncate text-[11px] text-muted-foreground">{title}</div>
      </div>
    </>
  );
}

function SidebarNav({
  nav,
  path,
  collapsed,
  showClose,
  onClose,
  onToggleCollapse,
  tabCounts = {},
}: {
  nav: NavItem[];
  path: string;
  collapsed: boolean;
  showClose?: boolean;
  onClose?: () => void;
  onToggleCollapse?: () => void;
  tabCounts?: Record<string, number>;
}) {
  const labelClass = collapsed ? "md:hidden" : undefined;

  return (
    <>
      <div
        className={cn(
          "relative flex items-center gap-3 px-4 h-16",
          collapsed && "md:h-auto md:flex-col md:gap-2 md:px-2 md:py-3",
        )}
      >
        <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-white/95 dark:bg-white">
          <Image
            src="/logo.jpg"
            alt="SCOT Campus"
            width={36}
            height={36}
            className="size-9 object-contain p-0.5"
            priority
          />
        </div>
        <div className={cn("min-w-0 flex-1 leading-tight whitespace-nowrap", labelClass)}>
          <div className="text-sm font-semibold text-sidebar-accent-foreground">SCOT Campus</div>
          <div className="text-[11px] opacity-60">UMS</div>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              "hidden size-8 shrink-0 place-items-center rounded-lg text-sidebar-foreground/70 transition-colors duration-200 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:grid",
              !collapsed && "ml-auto",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronsLeft
              className={cn(
                "size-4 transition-transform duration-300 ease-out",
                collapsed && "rotate-180",
              )}
            />
          </button>
        )}
        {showClose && (
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-sidebar-accent"
            aria-label="Close sidebar"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 md:mt-4">
        <p className={cn("px-3 pb-2 text-[10px] font-semibold tracking-widest uppercase opacity-40", labelClass)}>
          Workspace
        </p>
        {nav.map((n) => {
          const itemClass =
            "relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors";

          if (n.external) {
            return (
              <a
                key={n.label}
                href={n.to}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className={cn(
                  itemClass,
                  "group hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  collapsed && "md:justify-center",
                )}
                title={collapsed ? `${n.label} (opens in new tab)` : undefined}
                aria-label={`${n.label} (opens in new tab)`}
              >
                <n.icon className="size-[18px] shrink-0" />
                <span className={cn("min-w-0 flex-1 whitespace-nowrap", labelClass)}>{n.label}</span>
              </a>
            );
          }

          const active =
            path === n.to ||
            (n.to === "/assets" && path.startsWith("/assets")) ||
            (n.to === "/inventory" && path.startsWith("/inventory")) ||
            (n.to === "/procurement" && path.startsWith("/procurement")) ||
            (n.to === "/approvals" && path.startsWith("/approvals")) ||
            (n.to === "/my-assets" && path.startsWith("/my-assets")) ||
            (n.to === "/tasks" && path.startsWith("/tasks")) ||
            (n.to === "/bookings" && path.startsWith("/bookings")) ||
            (n.to === "/reports" &&
              path === "/reports") ||
            (n.to === "/evaluation" && path.startsWith("/evaluation")) ||
            (n.to === "/library" && path === "/library") ||
            (n.to === "/library/manage" && path.startsWith("/library/manage")) ||
            (n.to === "/requests" && path.startsWith("/requests"));
          const bellCount = tabCounts[n.to] ?? 0;
          return (
            <Link
              key={`${n.label}-${n.to}`}
              href={n.to}
              onClick={onClose}
              title={
                collapsed
                  ? bellCount > 0
                    ? `${n.label} (${bellCount} unread)`
                    : n.label
                  : undefined
              }
              className={cn(
                itemClass,
                collapsed && "md:justify-center",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : bellCount > 0
                    ? "bg-gold/10 text-sidebar-accent-foreground ring-1 ring-gold/30 hover:bg-gold/15"
                    : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              {active && <span className="absolute top-2 -left-3 h-6 w-1 rounded-r-full bg-gold" />}
              <n.icon className="size-[18px] shrink-0" />
              <span className={cn("min-w-0 flex-1 truncate whitespace-nowrap", labelClass)}>{n.label}</span>
              <TabNotificationBell count={bellCount} collapsed={collapsed} />
            </Link>
          );
        })}
      </nav>
      <SidebarCatMascot collapsed={collapsed} />
    </>
  );
}

function AppFooter() {
  return (
    <footer className="sticky bottom-0 z-20 border-t border-slate-200/80 bg-white/90 px-4 py-2 text-center text-xs font-normal text-slate-600 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90 dark:text-slate-300">
      Design and Developed By The{" "}
      <span className="font-bold text-[#60A5FA]">
        Digital Infrastructure
      </span>{" "}
      Department
    </footer>
  );
}

/** Public pages (for example /bookings/public) skip the staff shell, its data hooks, and its role redirects. */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (isPublicRoute(path)) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="flex-1">{children}</div>
        <AppFooter />
      </div>
    );
  }
  return <StaffShell>{children}</StaffShell>;
}

function StaffShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpenForKey, setMobileOpenForKey] = useState<string | null>(null);
  const { toggle: toggleTheme } = useTheme();
  const path = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const { view, ready } = useDashboardView();
  const mobileNavKey = `${path}::${view}`;
  const mobileOpen = mobileOpenForKey === mobileNavKey;
  const setMobileOpen = (open: boolean) =>
    setMobileOpenForKey(open ? mobileNavKey : null);
  const actor = useDashboardActor();
  useNotificationSocket(actor.user?.id ?? null);
  const staffDashboard = isStaffDashboard(view);
  const canSuperviseLeaves =
    view === "EMPLOYEE" || view === "HOD" || view === "COO";
  const hodPending = useHodPendingLeaves(
    canSuperviseLeaves ? actor.user?.id ?? null : null,
    { refetchInterval: false, staleTime: 60_000 },
  );
  const hasTeam = (hodPending.data?.subordinateCount ?? 0) > 0;
  const isCfo = actor.user?.role === "CFO";
  const isFinanceHod =
    (view === "HOD" &&
      (actor.user?.department?.name ?? "").toLowerCase() === "finance") ||
    isCfo;
  const isLibrarian = isLibrarianUser(actor.user);
  const { counts: rawTabCounts } = useTabNotificationBells(
    actor.user?.id ?? null,
    view,
    path,
    {
      hasTeam,
      isFinanceHod,
      isCfo,
    },
  );
  const pendingLeavesCount = hodPending.data?.items?.length ?? 0;
  const tabCounts =
    pendingLeavesCount > 0 && view !== "COO"
      ? {
          ...rawTabCounts,
          "/leaves/approvals": Math.max(
            rawTabCounts["/leaves/approvals"] ?? 0,
            pendingLeavesCount,
          ),
        }
      : rawTabCounts;
  const nav = navFor(view, { hasTeam, isFinanceHod, isLibrarian });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!ready) return;
    if (
      path === "/profile" &&
      view !== "EMPLOYEE" &&
      view !== "HOD" &&
      view !== "COO"
    ) {
      router.replace("/");
    }
    if (path === "/settings" && !hasSettingsSections(view)) {
      router.replace("/");
    }
    if (path.startsWith("/attendance") && view === "ADMIN_LOGISTICS") {
      router.replace("/");
    }
    if ((path === "/work-log" || path.startsWith("/assets")) && view !== "DI") {
      router.replace("/");
    }
    if (
      path === "/reports" &&
      view !== "DI" &&
      view !== "ADMIN_LOGISTICS"
    ) {
      router.replace("/");
    }
    if (path.startsWith("/bookings") && !canAccessBookings(view)) {
      router.replace("/");
    }
    if (path.startsWith("/inventory") && view !== "ADMIN_LOGISTICS") {
      router.replace("/");
    }
    if (path.startsWith("/approvals")) {
      if (view !== "COO" && view !== "ADMIN_LOGISTICS" && view !== "DI") {
        router.replace("/");
      }
    }
    if (path.startsWith("/procurement")) {
      // Wait for actor profile before redirecting Finance HOD or CFO on direct page loads.
      if (
        view !== "DI" &&
        view !== "COO" &&
        view !== "ADMIN_LOGISTICS" &&
        Boolean(actor.user)
      ) {
        const financeAccess =
          (view === "HOD" &&
            (actor.user?.department?.name ?? "").toLowerCase() === "finance") ||
          actor.user?.role === "CFO";
        if (!financeAccess) {
          router.replace("/");
        }
      }
    }
    if (path === "/admin" || path.startsWith("/admin/")) {
      router.replace("/");
    }
    if (path.startsWith("/my-assets") && !canAccessEmployeeSelfService(view)) {
      router.replace("/");
    }
    if (path.startsWith("/tasks") && !canAccessEmployeeSelfService(view)) {
      router.replace("/");
    }
    if (path === "/leaves/approvals") {
      if (!canAccessLeaveApprovals(view)) router.replace("/");
    } else if (
      (path === "/leaves" || path.startsWith("/leaves/")) &&
      !canAccessEmployeeSelfService(view)
    ) {
      router.replace("/");
    }
    if (path.startsWith("/evaluation") && !canSeeEvaluation(view)) {
      router.replace("/");
    }
    if (path.startsWith("/requests") && !canSeeRequests(view)) {
      router.replace("/");
    }
    if (path.startsWith("/holidays") && !canManageCampusHolidays(view)) {
      router.replace("/");
    }
    if (path.startsWith("/recruitment") && !canAccessRecruitment(view)) {
      router.replace("/");
    }
    if (path.startsWith("/classrooms") && !canManageClassrooms(view)) {
      router.replace("/");
    }
    if (path.startsWith("/library/manage") && Boolean(actor.user) && !isLibrarian) {
      router.replace("/library");
    }
  }, [actor.user, isLibrarian, path, ready, router, view]);

  return (
    <div className="flex min-h-screen w-full">
      <ActivityVisitTracker />
      <NewEmployeeWelcomeModal
        userId={actor.user?.id ?? null}
        enabled={canAccessEmployeeSelfService(view)}
      />
      <AnnualLeaveReminderModal
        userId={actor.user?.id ?? null}
        enabled={canAccessEmployeeSelfService(view)}
      />
      {/* Desktop sidebar — no slide animation */}
      <aside
        className={cn(
          "sticky top-0 z-auto hidden h-screen w-[248px] shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-300 ease-in-out md:flex",
          collapsed && "md:w-[72px]",
        )}
      >
        <SidebarNav
          nav={nav}
          path={path}
          collapsed={collapsed}
          tabCounts={tabCounts}
          onToggleCollapse={() => setCollapsed((c) => !c)}
        />
      </aside>

      {/* Mobile drawer — slide + fade (desktop sidebar above is separate) */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.button
            key="mobile-menu-backdrop"
            type="button"
            aria-label="Close menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOBILE_MENU_DURATION, ease: "easeOut" }}
            className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm md:hidden dark:bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {mobileOpen && (
          <motion.aside
            key="mobile-menu-panel"
            initial={{ x: "-100%", opacity: 0.85 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0.85 }}
            transition={{ duration: MOBILE_MENU_DURATION, ease: MOBILE_MENU_EASE }}
            className="fixed inset-y-0 left-0 z-50 flex h-dvh w-[248px] flex-col bg-sidebar text-sidebar-foreground shadow-xl md:hidden"
          >
            <SidebarNav
              nav={nav}
              path={path}
              collapsed={false}
              tabCounts={tabCounts}
              showClose
              onClose={() => setMobileOpen(false)}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-2 border-x-0 border-t-0 px-3 sm:gap-4 sm:px-6">
          <button
            type="button"
            className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="size-5" />
          </button>
          <div className="relative min-w-0 max-w-md flex-1">
            <button
              id="global-search"
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border bg-muted/60 pr-3 pl-3 text-left text-sm text-muted-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring sm:pr-16"
            >
              <Search className="size-4 shrink-0" />
              <span className="truncate sm:hidden">Search…</span>
              <span className="hidden truncate sm:inline">Jump to any module or workspace…</span>
            </button>
            <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
              Ctrl K
            </kbd>
          </div>
          <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
            <CommandInput placeholder="Type a module name (e.g. Bookings, Requests, Leaves, Assets)…" />
            <CommandList>
              <CommandEmpty>No matching module found.</CommandEmpty>
              <CommandGroup heading="Navigation">
                {nav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem
                      key={item.to}
                      value={`${item.label} ${item.to}`}
                      onSelect={() => {
                        setSearchOpen(false);
                        router.push(item.to);
                      }}
                    >
                      <Icon className="mr-2 size-4" />
                      <span>{item.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              {canAccessEmployeeSelfService(view) ? (
                <CommandGroup heading="Quick Actions">
                  <CommandItem
                    value="Apply for leave"
                    onSelect={() => {
                      setSearchOpen(false);
                      router.push("/leaves?apply=1");
                    }}
                  >
                    <CalendarCheck className="mr-2 size-4" />
                    <span>Apply for leave</span>
                  </CommandItem>
                  <CommandItem
                    value="Open IT support ticket"
                    onSelect={() => {
                      setSearchOpen(false);
                      router.push("/helpdesk");
                    }}
                  >
                    <LifeBuoy className="mr-2 size-4" />
                    <span>Raise IT helpdesk ticket</span>
                  </CommandItem>
                  <CommandItem
                    value="Submit letter request or resignation"
                    onSelect={() => {
                      setSearchOpen(false);
                      router.push("/requests");
                    }}
                  >
                    <Inbox className="mr-2 size-4" />
                    <span>Submit letter request / HR meeting / resignation</span>
                  </CommandItem>
                </CommandGroup>
              ) : null}
            </CommandList>
          </CommandDialog>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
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
                  imageUrl={actor.user?.profileImageUrl}
                />
              </Link>
            ) : (
              <div className="flex items-center gap-2.5 border-l pl-3">
                <IdentityAvatar
                  initials={actor.initials}
                  name={actor.workspace.shortLabel}
                  title={actor.displayName || actor.workspace.eyebrow}
                  imageUrl={actor.user?.profileImageUrl}
                />
              </div>
            )}
          </div>
        </header>
        <motion.main
          key={path}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className={cn("page-stage flex-1 p-3.5 pb-16 sm:p-6 sm:pb-12 lg:p-8 lg:pb-12", themeForPath(path).canvas)}
        >
          {children}
        </motion.main>
        <AppFooter />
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
  const path = usePathname();
  const theme = themeForPath(path);
  const onNavy = theme.banner.includes("from-[#071b3c]");

  return (
    <div
      className={cn(
        "mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-4 py-4 shadow-sm sm:px-5",
        theme.banner,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <MotionMark icon={theme.icon} className={theme.mark} />
        <div className="min-w-0">
          <p
            className={cn(
              "text-xs font-medium tracking-wider uppercase",
              onNavy ? "text-[#f4b700]" : "text-steel dark:text-primary",
            )}
          >
            {eyebrow}
          </p>
          <h1
            className={cn(
              "mt-1 font-sans text-2xl font-bold tracking-tight",
              onNavy ? "text-white" : "text-slate-900 dark:text-slate-100",
            )}
          >
            {title}
          </h1>
        </div>
      </div>
      {children}
    </div>
  );
}

function MotionMark({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className={cn(
        "relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl shadow-sm",
        className,
      )}
      animate={reduce ? undefined : { y: [0, -4, 0] }}
      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
    >
      <motion.span
        className="absolute inset-1 rounded-xl bg-white/40 dark:bg-white/10"
        animate={reduce ? undefined : { scale: [0.85, 1.05, 0.85], opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.span
        animate={reduce ? undefined : { rotate: [0, -8, 8, 0] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        className="relative"
      >
        <Icon className="size-6" />
      </motion.span>
    </motion.span>
  );
}
