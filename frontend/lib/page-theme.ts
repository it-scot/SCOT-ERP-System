import type { LucideIcon } from "lucide-react";
import {
  Armchair,
  BarChart3,
  Boxes,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clock,
  FileStack,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Library,
  LifeBuoy,
  LineChart,
  ListTodo,
  Package,
  Settings,
  ShoppingCart,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";

export type PageTheme = {
  canvas: string;
  banner: string;
  mark: string;
  icon: LucideIcon;
};

const home: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(244,183,0,0.2),transparent_42%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(244,183,0,0.14),transparent_46%)]",
  banner:
    "border-[#f4b700]/50 bg-gradient-to-br from-amber-50 via-white to-sky-50 dark:border-amber-700/50 dark:from-amber-950 dark:via-slate-950 dark:to-sky-950",
  mark: "bg-[#071b3c] text-[#f4b700]",
  icon: LayoutDashboard,
};

const amber: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.22),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.16),transparent_46%)]",
  banner:
    "border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 dark:border-amber-700/60 dark:from-amber-950 dark:via-orange-950 dark:to-amber-900",
  mark: "bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300",
  icon: CalendarDays,
};

const emerald: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.2),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.16),transparent_46%)]",
  banner:
    "border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:border-emerald-700/60 dark:from-emerald-950 dark:via-teal-950 dark:to-emerald-900",
  mark: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300",
  icon: CalendarCheck,
};

const sky: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.2),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.16),transparent_46%)]",
  banner:
    "border-sky-200/80 bg-gradient-to-br from-sky-50 via-white to-blue-50 dark:border-sky-700/60 dark:from-sky-950 dark:via-blue-950 dark:to-sky-900",
  mark: "bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300",
  icon: CalendarRange,
};

const rose: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(244,63,94,0.16),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(244,63,94,0.14),transparent_46%)]",
  banner:
    "border-rose-200/80 bg-gradient-to-br from-rose-50 via-white to-orange-50 dark:border-rose-700/60 dark:from-rose-950 dark:via-rose-950 dark:to-orange-950",
  mark: "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300",
  icon: LifeBuoy,
};

const violet: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.18),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.16),transparent_46%)]",
  banner:
    "border-violet-200/80 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 dark:border-violet-700/60 dark:from-violet-950 dark:via-fuchsia-950 dark:to-violet-900",
  mark: "bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300",
  icon: FileStack,
};

const blue: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(34,76,148,0.18),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(96,165,250,0.16),transparent_46%)]",
  banner:
    "border-blue-200/80 bg-gradient-to-br from-blue-50 via-white to-indigo-50 dark:border-blue-600/60 dark:from-blue-900 dark:via-indigo-950 dark:to-blue-950",
  mark: "bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300",
  icon: Users,
};

const teal: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.2),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(45,212,191,0.14),transparent_46%)]",
  banner:
    "border-teal-200/80 bg-gradient-to-br from-teal-50 via-white to-cyan-50 dark:border-teal-600/60 dark:from-teal-950 dark:via-cyan-950 dark:to-teal-900",
  mark: "bg-teal-100 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300",
  icon: Clock,
};

const gold: PageTheme = {
  canvas:
    "bg-[radial-gradient(ellipse_at_top_right,rgba(244,183,0,0.24),transparent_46%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(244,183,0,0.16),transparent_46%)]",
  banner:
    "border-amber-200/90 bg-gradient-to-br from-amber-50 via-white to-yellow-50 dark:border-amber-600/60 dark:from-amber-950 dark:via-yellow-950 dark:to-amber-900",
  mark: "bg-[#f4b700] text-[#071b3c]",
  icon: CalendarRange,
};

const ROUTES: Array<{ prefix: string; theme: PageTheme }> = [
  { prefix: "/leaves/approvals", theme: { ...emerald, icon: ClipboardCheck } },
  { prefix: "/leaves", theme: amber },
  { prefix: "/attendance", theme: teal },
  { prefix: "/workspace", theme: { ...blue, icon: LayoutGrid } },
  { prefix: "/holidays", theme: { ...gold, icon: CalendarRange } },
  { prefix: "/helpdesk", theme: rose },
  { prefix: "/bookings", theme: { ...sky, icon: Armchair } },
  { prefix: "/classrooms", theme: { ...sky, icon: Armchair } },
  { prefix: "/policies", theme: violet },
  { prefix: "/evaluation", theme: { ...violet, icon: LineChart } },
  { prefix: "/library", theme: { ...gold, icon: Library } },
  { prefix: "/requests", theme: { ...sky, icon: Inbox } },
  { prefix: "/settings", theme: { ...blue, icon: Settings } },
  { prefix: "/tasks", theme: { ...blue, icon: ListTodo } },
  { prefix: "/staff", theme: blue },
  { prefix: "/recruitment", theme: { ...emerald, icon: UserPlus } },
  { prefix: "/assets", theme: { ...teal, icon: Boxes } },
  { prefix: "/my-assets", theme: { ...teal, icon: Package } },
  { prefix: "/inventory", theme: { ...teal, icon: Boxes } },
  { prefix: "/procurement", theme: { ...gold, icon: ShoppingCart } },
  { prefix: "/approvals", theme: { ...emerald, icon: ClipboardCheck } },
  { prefix: "/reports", theme: { ...violet, icon: BarChart3 } },
  { prefix: "/work-log", theme: { ...teal, icon: Clock } },
  { prefix: "/profile", theme: { ...rose, icon: UserRound } },
  { prefix: "/admin", theme: { ...blue, icon: Settings } },
];

export function themeForPath(path: string): PageTheme {
  const match = ROUTES.find(
    (route) => path === route.prefix || path.startsWith(`${route.prefix}/`),
  );
  return match?.theme ?? home;
}
