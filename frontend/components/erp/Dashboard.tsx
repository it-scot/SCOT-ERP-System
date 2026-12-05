"use client";

import { motion } from "framer-motion";
import {
  CalendarPlus,
  ClipboardCheck,
  FileStack,
  Fingerprint,
  ListTodo,
  Package,
  LifeBuoy,
  Clock,
  TrendingUp,
  LogIn,
  LogOut,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { StatusPill } from "@/components/erp/StatusPill";
import { useAssets } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { currentAssignee } from "@/lib/assets";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { useNotifications } from "@/hooks/use-notifications";
import { useMyTasks, useTaskSummary, useTeamTasks } from "@/hooks/use-tasks";
import { useTickets } from "@/hooks/use-tickets";
import { UnreadBadge } from "@/components/erp/helpdesk/UnreadBadge";
import { formatTaskDate, TASK_STATUS_LABELS, taskHref } from "@/lib/tasks";
import { previewTicketMessage, TICKET_STATUS_LABELS } from "@/lib/tickets";
import { helpdeskTicketHref } from "@/lib/notifications";
import {
  formatMinutesAsClock,
  formatTimeAsClock,
  formatTimeShort,
  formatWorkingDays,
  parseTimeToMinutes,
} from "@/lib/shifts";
import { STAFF_TYPE_LABELS, type UserDetail } from "@/lib/users";
import { cn } from "@/lib/utils";

const OT_CYCLE_MINUTES = 30;
/** Fallback only while user detail / shift is still loading. */
const FALLBACK_SHIFT_START = 8 * 60;
const FALLBACK_SHIFT_END = 17 * 60;

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    // 1s tick keeps OT cycle countdown / progress live.
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** OT starts at shift end and credits 0.5h every completed 30-minute cycle. */
function getOtCycle(minsFromMidnight: number, shiftEndMins: number) {
  const overtimeMins = Math.max(0, minsFromMidnight - shiftEndMins);
  const inOt = minsFromMidnight >= shiftEndMins;
  const completedCycles = Math.floor(overtimeMins / OT_CYCLE_MINUTES);
  const intoCycle = overtimeMins % OT_CYCLE_MINUTES;
  const minsToNextCycle =
    intoCycle === 0 ? OT_CYCLE_MINUTES : OT_CYCLE_MINUTES - intoCycle;
  return {
    inOt,
    overtimeMins,
    otHours: completedCycles * 0.5,
    cycleProgress: intoCycle / OT_CYCLE_MINUTES,
    minsToNextCycle,
    nextCycleAtMins: shiftEndMins + (completedCycles + 1) * OT_CYCLE_MINUTES,
  };
}

function formatOtHours(hours: number) {
  const label = hours % 1 === 0 ? String(hours) : hours.toFixed(1);
  return `${label}h`;
}

function Card({
  children,
  className,
  delay = 0,
  dark = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  dark?: boolean;
}) {
  const mounted = useHasMounted();
  return (
    <motion.div
      initial={mounted ? { opacity: 0, y: 12 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className={cn(
        dark ? "bg-gradient-navy text-navy-foreground shadow-lg" : "glass glass-hover",
        "rounded-2xl p-5",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

function Gauge({
  pct,
  arcClassName = "stroke-gold",
}: {
  pct: number;
  /** Progress arc color (default gold for Time-to-Leave). */
  arcClassName?: string;
}) {
  const r = 70,
    c = Math.PI * r;
  return (
    <svg viewBox="0 0 180 100" className="w-full max-w-[240px]">
      <path
        d="M20 90 A70 70 0 0 1 160 90"
        fill="none"
        className="stroke-muted"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <motion.path
        d="M20 90 A70 70 0 0 1 160 90"
        fill="none"
        className={arcClassName}
        strokeWidth="14"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - pct) }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      />
    </svg>
  );
}

const fmt = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}h ${String(Math.floor(m % 60)).padStart(2, "0")}m`;

export function Dashboard() {
  const { firstName, displayName, user, detail, view } = useDashboardActor();
  const router = useRouter();
  const mounted = useHasMounted();
  const now = useNow();
  const assignedShift =
    detail?.shift ??
    (user && "shift" in user ? (user as UserDetail).shift : null);
  const shiftStartMins =
    parseTimeToMinutes(assignedShift?.startTime ?? "") ?? FALLBACK_SHIFT_START;
  const shiftEndMins =
    parseTimeToMinutes(assignedShift?.endTime ?? "") ?? FALLBACK_SHIFT_END;
  const shiftSpan = Math.max(1, shiftEndMins - shiftStartMins);
  const shiftStartLabel = assignedShift
    ? formatTimeAsClock(assignedShift.startTime)
    : formatMinutesAsClock(shiftStartMins);
  const shiftEndLabel = assignedShift
    ? formatTimeAsClock(assignedShift.endTime)
    : formatMinutesAsClock(shiftEndMins);
  const shiftStartShort = assignedShift
    ? formatTimeShort(assignedShift.startTime)
    : formatTimeShort(
        `${String(Math.floor(shiftStartMins / 60)).padStart(2, "0")}:${String(shiftStartMins % 60).padStart(2, "0")}`,
      );
  const shiftEndShort = assignedShift
    ? formatTimeShort(assignedShift.endTime)
    : formatTimeShort(
        `${String(Math.floor(shiftEndMins / 60)).padStart(2, "0")}:${String(shiftEndMins % 60).padStart(2, "0")}`,
      );
  const workingDaysLabel = formatWorkingDays(assignedShift?.offDays ?? [6, 7]);
  const mins = now
    ? now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
    : shiftStartMins;
  const pct = Math.min(1, Math.max(0, (mins - shiftStartMins) / shiftSpan));
  const left = Math.max(0, shiftEndMins - mins);
  const ot = getOtCycle(mins, shiftEndMins);
  const overtime = ot.overtimeMins;
  const predictedExitLabel = formatMinutesAsClock(shiftEndMins + 4);
  const ticketsQuery = useTickets(
    user?.id
      ? { actorUserId: user.id, actorRole: user.role, sort: "createdAt", order: "desc" }
      : null,
  );
  const notificationsQuery = useNotifications(user?.role === "HOD" ? user.id : null);
  const myAssets = useAssets(
    { userId: user?.id },
    { enabled: Boolean(user?.id) },
  );
  const assignedAssets = (myAssets.data ?? []).slice(0, 4);
  const recentTickets = (ticketsQuery.data ?? []).slice(0, 4);
  const hodAlerts = (notificationsQuery.data?.items ?? []).slice(0, 4);
  const myTasks = useMyTasks(
    view === "EMPLOYEE" || view === "COO" ? (user?.id ?? null) : null,
  );
  const teamTasks = useTeamTasks(view === "HOD" ? user?.id ?? null : null);
  const taskSummary = useTaskSummary(view === "HOD" ? user?.id ?? null : null);
  const previewTasks = ((view === "HOD" ? teamTasks.data : myTasks.data) ?? []).slice(0, 4);
  const tasksLoading = view === "HOD" ? teamTasks.isLoading : myTasks.isLoading;
  // Employee / HOD assets live under My Profile → Assets; COO keeps `/my-assets`.
  const assetsInProfile = view === "EMPLOYEE" || view === "HOD";
  const assetsListHref = assetsInProfile ? "/profile?tab=assets" : "/my-assets";
  const assetDetailHref = (assetId: string) =>
    assetsInProfile
      ? `/profile?tab=assets&asset=${assetId}`
      : `/my-assets?asset=${assetId}`;

  const actions = [
    { label: "Apply Leave", icon: CalendarPlus, desc: "Submit a leave request", primary: true, href: "/leaves?apply=1" },
    ...(view === "HOD"
      ? [
          {
            label: "Assign Task",
            icon: ListTodo,
            desc: "Create a task for your department",
            href: "/tasks?assign=1",
          },
          {
            label: "Leave Approvals",
            icon: ClipboardCheck,
            desc: "Review team leave requests",
            href: "/leaves/approvals",
          },
        ]
      : [
          {
            label: "My Tasks",
            icon: ListTodo,
            desc: "View and update assigned work",
            href: "/tasks",
          },
        ]),
    ...(view === "COO"
      ? [
          {
            label: "Approvals",
            icon: ClipboardCheck,
            desc: "Policy and procurement approvals",
            href: "/approvals",
          },
        ]
      : []),
    { label: "Raise IT Support Ticket", icon: LifeBuoy, desc: "Avg. response 18 min", href: "/helpdesk" },
    { label: "My Assets", icon: Package, desc: "View assigned campus assets", href: assetsListHref },
    {
      label: "Policies",
      icon: FileStack,
      desc:
        view === "COO" || view === "DI" || view === "ADMIN_LOGISTICS"
          ? "Browse campus policies by status"
          : "View and download approved policies",
      href: "/policies",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={now ? now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : "Today"}
        title={
          firstName
            ? `Good day, ${firstName}`
            : displayName
              ? `Good day, ${displayName}`
              : "Good day"
        }
      >
        <StatusPill status="Active" />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card dark delay={0}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs tracking-wider uppercase opacity-70">
              <Clock className="size-3.5" /> Working Shift
            </span>
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold text-gold-foreground">
              {user ? STAFF_TYPE_LABELS[user.staffType] : "Staff"}
            </span>
          </div>
          <div className="mt-6 text-3xl font-semibold tracking-tight">
            {shiftStartLabel} – {shiftEndLabel}
          </div>
          <p className="mt-1 text-sm opacity-70">
            {assignedShift?.name ? `${assignedShift.name} · ` : null}
            {workingDaysLabel}
          </p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-navy-foreground/15">
            <motion.div className="h-full bg-gold" initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 1 }} />
          </div>
          <div className="mt-2 flex justify-between text-[11px] opacity-60">
            <span>{shiftStartShort}</span>
            <span>{Math.round(pct * 100)}% of shift</span>
            <span>{shiftEndShort}</span>
          </div>
        </Card>

        <Card delay={0.05}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {ot.inOt ? "Overtime cycle" : "Time-to-Leave Predictor"}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-success" /> Live
            </span>
          </div>
          {ot.inOt ? (
            <>
              <div className="relative mt-3 flex flex-col items-center">
                <Gauge
                  pct={ot.cycleProgress}
                  arcClassName="stroke-[#0bfa02] dark:stroke-[#0bfa02]/90"
                />
                <div className="absolute bottom-0 text-center">
                  <div className="text-2xl font-semibold tabular-nums text-foreground">
                    {formatOtHours(ot.otHours)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">OT credited</div>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Next cycle in</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {fmt(ot.minsToNextCycle)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-[#0bfa02] dark:bg-[#0bfa02]/90"
                    initial={false}
                    animate={{ width: `${ot.cycleProgress * 100}%` }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  />
                </div>
                <p className="text-center text-[11px] text-muted-foreground">
                  Next cycle at{" "}
                  <span className="font-medium text-foreground">
                    {formatMinutesAsClock(ot.nextCycleAtMins)}
                  </span>
                  {" · "}30-min blocks from {shiftEndLabel}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="relative mt-3 flex flex-col items-center">
                <Gauge pct={pct} />
                <div className="absolute bottom-0 text-center">
                  <div className="text-2xl font-semibold tabular-nums">{fmt(left)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    until {shiftEndLabel}
                  </div>
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Predicted exit{" "}
                <span className="font-medium text-foreground">{predictedExitLabel}</span>{" "}
                based on 30-day pattern
              </p>
            </>
          )}
        </Card>

        <Card delay={0.1}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Fingerprint className="size-4 text-steel dark:text-primary" /> Attendance
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              <RefreshCw className="size-3 animate-spin [animation-duration:3s]" /> ZKTeco synced
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-muted p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <LogIn className="size-3" /> In-Time
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums">07:52 AM</div>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <LogOut className="size-3" /> Out-Time
              </div>
              <div className="mt-1 text-lg font-semibold text-muted-foreground tabular-nums">
                {overtime > 0 ? "Pending" : "—:—"}
              </div>
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-dashed p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <TrendingUp className="size-3.5" /> Overtime today
              </span>
              <span className="font-semibold tabular-nums">
                {ot.inOt ? formatOtHours(ot.otHours) : fmt(overtime)}
              </span>
            </div>
            {ot.inOt && (
              <p className="mt-1.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                Next cycle at{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {formatMinutesAsClock(ot.nextCycleAtMins)}
                </span>
                {" · "}
                {fmt(ot.minsToNextCycle)} left
              </p>
            )}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">Device SC-ZK-04 · Main Gate · last ping 4s ago</p>
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-medium text-muted-foreground">Quick actions</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {actions.map((a, i) => (
          <motion.button
            key={a.label}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
            initial={mounted ? { opacity: 0, y: 10 } : false}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.05 } }}
            onClick={() => {
              if (a.href) router.push(a.href);
            }}
            className={`flex items-center gap-4 rounded-2xl p-4 text-left ${a.primary ? "group btn-primary shadow-md" : "glass glass-hover"}`}
          >
            <span
              className={`grid size-11 place-items-center rounded-xl ${a.primary ? "bg-gold text-gold-foreground transition-colors duration-200 group-hover:bg-black/10 group-hover:text-black" : "bg-accent text-steel dark:text-primary"}`}
            >
              <a.icon className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold">{a.label}</span>
              <span className="block text-xs opacity-70">{a.desc}</span>
            </span>
          </motion.button>
        ))}
      </div>

      <Card className="mt-8" delay={0.16}>
        <div className="mb-1 flex items-center justify-between">
          <div className="text-sm font-medium">{view === "HOD" ? "Team tasks" : "My tasks"}</div>
          <Link href="/tasks" className="text-xs font-medium text-steel hover:underline dark:text-primary">
            View all
          </Link>
        </div>
        {view === "HOD" && (
          <p className="mb-3 font-sans text-xs text-slate-500">
            {taskSummary.isLoading
              ? "Loading department summary…"
              : `${taskSummary.data?.total ?? 0} this month · ${taskSummary.data?.pending ?? 0} pending · ${taskSummary.data?.overdue ?? 0} overdue`}
          </p>
        )}
        <div className="divide-y text-sm">
          {tasksLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-muted" />
          ) : previewTasks.length === 0 ? (
            <p className="py-3 text-slate-500">
              {view === "HOD" ? "No team tasks yet." : "No tasks assigned to you yet."}
            </p>
          ) : (
            previewTasks.map((task) => (
              <Link
                key={task.id}
                href={taskHref(task.id)}
                className="flex items-center justify-between gap-3 py-3 hover:text-steel"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{task.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {view === "HOD" ? task.assignedTo.fullName : "Due"} · {formatTaskDate(task.dueDate)}
                  </span>
                </span>
                <StatusPill status={TASK_STATUS_LABELS[task.status]} />
              </Link>
            ))
          )}
        </div>
      </Card>

      {view === "HOD" && (
        <Card className="mt-8" delay={0.18}>
          <div className="mb-1 flex items-center justify-between">
            <div className="text-sm font-medium">Team IT tickets</div>
            <Link href="/helpdesk" className="text-xs font-medium text-steel hover:underline dark:text-primary">
              Open helpdesk
            </Link>
          </div>
          <p className="mb-3 font-sans text-xs text-slate-500">
            You are notified when a team member opens or closes an IT ticket.
          </p>
          <div className="divide-y text-sm">
            {notificationsQuery.isLoading ? (
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
            ) : hodAlerts.length === 0 ? (
              <p className="py-3 text-slate-500">No team ticket alerts yet.</p>
            ) : (
              hodAlerts.map((item) => (
                <Link
                  key={item.id}
                  href={helpdeskTicketHref(item.ticketId)}
                  className="flex items-start justify-between gap-3 py-3 hover:text-steel"
                >
                  <span className={item.isRead ? "text-slate-600 dark:text-slate-300" : "font-medium"}>
                    {item.message}
                  </span>
                  <StatusPill
                    status={
                      item.type === "TICKET_CLOSED"
                        ? "Closed"
                        : item.type === "TICKET_REOPENED"
                          ? "Reopened"
                          : "Open"
                    }
                  />
                </Link>
              ))
            )}
          </div>
        </Card>
      )}

      <Card className="mt-8" delay={0.18}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-medium">My assets</div>
          <Link href={assetsListHref} className="text-xs font-medium text-steel hover:underline dark:text-primary">
            View all
          </Link>
        </div>
        <div className="divide-y text-sm">
          {myAssets.isLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-muted" />
          ) : assignedAssets.length === 0 ? (
            <p className="py-3 text-slate-500">No campus assets are assigned to you.</p>
          ) : (
            assignedAssets.map((asset) => {
              const temporary = Boolean(currentAssignee(asset)?.isTemporary);
              return (
                <Link
                  key={asset.id}
                  href={assetDetailHref(asset.id)}
                  className="flex items-center justify-between gap-3 py-3 hover:text-steel"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{asset.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {asset.assetCode} · {asset.type}
                    </span>
                  </span>
                  {temporary ? <StatusPill status="Temporary" /> : <StatusPill status={asset.category === "IT" ? "IT" : "Non-IT"} />}
                </Link>
              );
            })
          )}
        </div>
      </Card>

      <Card className="mt-8" delay={0.2}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-medium">My tickets</div>
          <Link href="/helpdesk" className="text-xs font-medium text-steel hover:underline dark:text-primary">
            View all
          </Link>
        </div>
        <div className="divide-y text-sm">
          {ticketsQuery.isLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-muted" />
          ) : recentTickets.length === 0 ? (
            <p className="py-3 text-slate-500">You have not raised any IT tickets yet.</p>
          ) : (
            recentTickets.map((ticket) => (
              <Link
                key={ticket.id}
                href={helpdeskTicketHref(ticket.id, { feedback: ticket.status === "RESOLVED" })}
                className="flex items-center justify-between gap-3 py-3 hover:text-steel"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    {ticket.title} · {ticket.ticketNo}
                    <UnreadBadge count={ticket.unreadCount} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {ticket.lastMessage
                      ? `${ticket.lastMessage.senderName}: ${previewTicketMessage(ticket.lastMessage.body)}`
                      : "No messages yet"}
                  </span>
                </span>
                <StatusPill status={TICKET_STATUS_LABELS[ticket.status]} />
              </Link>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
