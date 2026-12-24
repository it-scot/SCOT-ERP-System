"use client";

import { motion } from "framer-motion";
import {
  Building2,
  CalendarDays,
  ClipboardList,
  Fingerprint,
  LifeBuoy,
  Inbox,
  Palmtree,
  ScrollText,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import {
  OverviewPanel,
  OverviewSummaryCards,
} from "@/components/erp/overview/OverviewPrimitives";
import { OverviewBookingCalendar } from "@/components/erp/overview/OverviewBookingCalendar";
import { ScotNewsSection } from "@/components/erp/overview/ScotNewsSection";
import { StatusPill } from "@/components/erp/StatusPill";
import { useCampusTodayAttendance } from "@/hooks/use-attendance";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { useHrPendingLeaves } from "@/hooks/use-leave";
import { useOnboardingList } from "@/hooks/use-onboarding";
import { useUsers } from "@/hooks/use-users";
import { formatClock } from "@/lib/attendance";
import {
  formatLeaveStaffName,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
} from "@/lib/leave";
import { formatStaffCardName, isInactiveStaff } from "@/lib/users";

const TILES: Array<{
  href: string;
  title: string;
  text: string;
  icon: LucideIcon;
  iconClass: string;
  wash: string;
}> = [
  {
    href: "/staff",
    title: "Staff",
    text: "Profiles, letters, and salary slips",
    icon: Users,
    iconClass: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    wash: "from-blue-500/10",
  },
  {
    href: "/requests",
    title: "Requests",
    text: "Letter requests grouped by employee",
    icon: Inbox,
    iconClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    wash: "from-amber-500/10",
  },
  {
    href: "/attendance",
    title: "Attendance",
    text: "Live biometric IN/OUT & reports",
    icon: Fingerprint,
    iconClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    wash: "from-emerald-500/10",
  },
  {
    href: "/leaves/approvals",
    title: "Leave register",
    text: "Campus leave, view only",
    icon: Palmtree,
    iconClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    wash: "from-amber-500/15",
  },
  {
    href: "/recruitment",
    title: "Onboarding",
    text: "Invites, files, and enrollment",
    icon: UserPlus,
    iconClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    wash: "from-emerald-500/10",
  },
  {
    href: "/policies",
    title: "Policies",
    text: "Upload and track campus PDFs",
    icon: ScrollText,
    iconClass: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
    wash: "from-violet-500/10",
  },
  {
    href: "/holidays",
    title: "Holidays",
    text: "Campus dates and booking blocks",
    icon: CalendarDays,
    iconClass: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    wash: "from-sky-500/10",
  },
  {
    href: "/helpdesk",
    title: "Helpdesk",
    text: "Raise an IT ticket",
    icon: LifeBuoy,
    iconClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    wash: "from-rose-500/10",
  },
];

const BAR_COLORS = [
  "bg-[#224c94]",
  "bg-[#f4b700]",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-rose-400",
];

function isPendingLeave(status: string) {
  return status.startsWith("PENDING");
}

export function HrOverview() {
  const actor = useDashboardActor();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const leavesQuery = useHrPendingLeaves(actor.user?.id ?? null);
  const onboardingQuery = useOnboardingList(actor.user?.id ?? null, "HR");
  const campusTodayQuery = useCampusTodayAttendance(true);

  const staff = useMemo(
    () => (usersQuery.data ?? []).filter((user) => !isInactiveStaff(user)),
    [usersQuery.data],
  );
  const leaves = leavesQuery.data?.items ?? [];
  const pendingLeaves = leaves.filter((item) => isPendingLeave(item.status));
  const onboardingOpen = (onboardingQuery.data ?? []).filter(
    (item) => item.status !== "ENROLLED" && item.status !== "CANCELLED",
  ).length;

  const departments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const person of staff) {
      const name = person.department?.name ?? "No department";
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .slice(0, 6);
  }, [staff]);
  const maxDepartment = departments[0]?.[1] ?? 1;

  const cards = [
    {
      label: "Active staff",
      value: staff.length,
      icon: Users,
      tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
      hint: "Shown in the staff directory",
    },
    {
      label: "Departments",
      value: departmentsQuery.data?.length ?? 0,
      icon: Building2,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
      hint: "Campus departments",
    },
    {
      label: "Awaiting a supervisor",
      value: pendingLeaves.length,
      icon: ClipboardList,
      tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
      hint: "HR can view, not decide",
    },
    {
      label: "Onboarding open",
      value: onboardingOpen,
      icon: UserPlus,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
      hint: "Invited, submitted, or confirmed",
    },
  ];

  const loading = usersQuery.isLoading || departmentsQuery.isLoading || leavesQuery.isLoading;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-[#071b3c] px-5 py-6 text-white shadow-md sm:px-7">
        <div className="pointer-events-none absolute -top-10 right-0 size-40 rounded-full bg-[#f4b700]/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 size-28 rounded-full bg-[#224c94]/70 blur-2xl" />
        <p className="text-xs font-medium tracking-wider text-[#f4b700] uppercase">Human Resources</p>
        <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-white">HR Dashboard</h1>
        <p className="mt-2 max-w-xl font-sans text-sm text-white/75">
          People records, leave, onboarding, and campus policies in one place.
        </p>
      </section>

      <OverviewSummaryCards cards={cards} loading={loading} columnsClassName="sm:grid-cols-2 xl:grid-cols-4" />

      <OverviewPanel
        title="Today's live attendance"
        subtitle={
          campusTodayQuery.data?.source === "BIOMETRIC"
            ? `Real-time from biosecurity-boot · ${campusTodayQuery.data.totalPunchesToday} punches today`
            : "Campus attendance snapshot for today"
        }
        icon={Fingerprint}
      >
        {campusTodayQuery.isLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
        ) : campusTodayQuery.isError ? (
          <p className="font-sans text-sm text-slate-500">
            Could not load today&apos;s attendance snapshot.
          </p>
        ) : campusTodayQuery.data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Present</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {campusTodayQuery.data.present}
                </p>
              </div>
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300">On Time</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {campusTodayQuery.data.onTime}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">Late</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {campusTodayQuery.data.late}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 dark:border-sky-900/60 dark:bg-sky-950/30">
                <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">On Leave</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {campusTodayQuery.data.onLeave}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-border dark:bg-muted/40">
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Not Punched</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {campusTodayQuery.data.notPunchedYet}
                </p>
              </div>
            </div>

            {campusTodayQuery.data.recentPunches.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Latest punches today
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {campusTodayQuery.data.recentPunches.slice(0, 4).map((punch) => (
                    <div
                      key={punch.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs dark:border-border dark:bg-card/80"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {punch.user ? formatStaffCardName(punch.user) : `PIN ${punch.pin}`}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {punch.user?.department?.name ?? "Biometric punch"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-semibold tabular-nums text-slate-700 dark:bg-muted dark:text-slate-200">
                        {formatClock(punch.time)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Link
              href="/attendance"
              className="inline-flex font-sans text-xs font-semibold text-[#224c94] hover:underline dark:text-primary"
            >
              Open Staff Attendance
            </Link>
          </div>
        ) : null}
      </OverviewPanel>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TILES.map((tile, index) => (
          <motion.div
            key={tile.href}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 + index * 0.04 }}
          >
            <Link
              href={tile.href}
              className={`group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-br ${tile.wash} to-white/90 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-border dark:to-card/90`}
            >
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tile.iconClass}`}>
                <tile.icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {tile.title}
                </span>
                <span className="mt-0.5 block font-sans text-xs text-slate-500 dark:text-slate-400">
                  {tile.text}
                </span>
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <OverviewPanel
          title="Where people sit"
          subtitle="Active staff by department"
          icon={Building2}
          className="lg:col-span-2"
        >
          {departments.length === 0 ? (
            <p className="font-sans text-sm text-slate-500">No active staff yet.</p>
          ) : (
            <ul className="space-y-3">
              {departments.map(([name, count], index) => (
                <li key={name}>
                  <div className="mb-1 flex items-center justify-between gap-3 font-sans text-xs">
                    <span className="truncate text-slate-700 dark:text-slate-200">{name}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${BAR_COLORS[index % BAR_COLORS.length]}`}
                      style={{ width: `${Math.max(8, (count / maxDepartment) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </OverviewPanel>

        <OverviewPanel
          title="Latest leave"
          subtitle="Newest applications across campus"
          icon={Palmtree}
          className="lg:col-span-3"
        >
          {leavesQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          ) : leaves.length === 0 ? (
            <p className="font-sans text-sm text-slate-500">No leave applications yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-border">
              {leaves.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatLeaveStaffName(item.user)}
                    </p>
                    <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                      {LEAVE_TYPE_LABELS[item.type]}
                    </p>
                  </div>
                  <StatusPill status={LEAVE_STATUS_LABELS[item.status]} />
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/leaves/approvals"
            className="mt-3 inline-flex font-sans text-xs font-semibold text-[#224c94] hover:underline dark:text-primary"
          >
            Open the leave register
          </Link>
        </OverviewPanel>
      </div>
      <OverviewBookingCalendar />
      <ScotNewsSection />
    </div>
  );
}
