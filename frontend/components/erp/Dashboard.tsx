"use client";

import { motion } from "framer-motion";
import {
  CalendarPlus,
  ClipboardCheck,
  Fingerprint,
  ListTodo,
  Package,
  LifeBuoy,
  Clock,
  TrendingUp,
  LogIn,
  LogOut,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import { ActivityContributionGraph } from "@/components/erp/overview/ActivityContributionGraph";
import { OverviewBookingCalendar } from "@/components/erp/overview/OverviewBookingCalendar";
import { ScotNewsSection } from "@/components/erp/overview/ScotNewsSection";
import { useAttendance, useAttendanceToday } from "@/hooks/use-attendance";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { useManagedHolidays } from "@/hooks/use-managed-holidays";
import { useNotifications } from "@/hooks/use-notifications";
import { useMyTasks, useTaskSummary, useTeamTasks } from "@/hooks/use-tasks";
import { isHolidayVisibleForStaff } from "@/lib/managed-holidays";
import { isSriLankaHoliday } from "@/lib/sri-lanka-holidays";
import { formatTaskDate, TASK_STATUS_LABELS, taskHref } from "@/lib/tasks";
import {
  ATTENDANCE_STATUS_LABELS,
  formatClock,
  formatDurationMinutes,
} from "@/lib/attendance";
import { helpdeskTicketHref } from "@/lib/notifications";
import {
  formatMinutesAsClock,
  formatTimeAsClock,
  formatTimeShort,
  formatWorkingDays,
  parseTimeToMinutes,
} from "@/lib/shifts";
import { formatStaffCardName, STAFF_TYPE_LABELS, type UserDetail } from "@/lib/users";
import { cn } from "@/lib/utils";

const OT_CYCLE_MINUTES = 30;
/** Fallback only while user detail / shift is still loading. */
const FALLBACK_SHIFT_START = 8 * 60;
const FALLBACK_SHIFT_END = 17 * 60;

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    // 15s tick keeps minute-granularity shift/OT countdown accurate without 1Hz full-dashboard re-renders.
    const t = setInterval(() => setNow(new Date()), 15_000);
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

function formatPunch(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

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
  const notificationsQuery = useNotifications(user?.role === "HOD" ? user.id : null);
  const hodAlerts = (notificationsQuery.data?.items ?? [])
    .filter(
      (item) =>
        Boolean(item.ticketId) ||
        item.type.startsWith("TICKET_") ||
        item.type.startsWith("QUEUE_"),
    )
    .slice(0, 4);
  const isHodActor = view === "HOD" && user?.role === "HOD";
  const myTasks = useMyTasks(
    view === "EMPLOYEE" || view === "COO" ? (user?.id ?? null) : null,
  );
  const teamTasks = useTeamTasks(isHodActor ? user?.id ?? null : null);
  const taskSummary = useTaskSummary(isHodActor ? user?.id ?? null : null);
  const previewTasks = ((isHodActor ? teamTasks.data : myTasks.data) ?? []).slice(0, 4);
  const tasksLoading = isHodActor ? teamTasks.isLoading : myTasks.isLoading;
  // Employee / HOD assets live under My Profile → Assets; COO keeps `/my-assets`.
  const assetsInProfile = view === "EMPLOYEE" || view === "HOD";
  const assetsListHref = assetsInProfile ? "/profile?tab=assets" : "/my-assets";

  const actions = [
    {
      label: "Apply Leave",
      icon: CalendarPlus,
      primary: true,
      href: "/leaves?apply=1",
      tone: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    },
    ...(view === "HOD"
      ? [
          {
            label: "Assign Task",
            icon: ListTodo,
            href: "/tasks?assign=1",
            tone: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
          },
          {
            label: "Leave Approvals",
            icon: ClipboardCheck,
            href: "/leaves/approvals",
            tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
          },
        ]
      : [
          {
            label: "My Tasks",
            icon: ListTodo,
            href: "/tasks",
            tone: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
          },
        ]),
    ...(view === "COO"
      ? [
          {
            label: "Approvals",
            icon: ClipboardCheck,
            href: "/approvals?tab=leave",
            tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
          },
        ]
      : []),
    {
      label: "Raise IT Support Ticket",
      icon: LifeBuoy,
      href: "/helpdesk",
      tone: "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
    },
    {
      label: "My Assets",
      icon: Package,
      href: assetsListHref,
      tone: "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
    },
  ];
  const clock = now ?? new Date();
  const attendanceQuery = useAttendance(user?.id ?? null, clock.getFullYear(), clock.getMonth() + 1);
  const todayAttendanceQuery = useAttendanceToday(user?.id ?? null);
  const todayKey = `${clock.getFullYear()}-${String(clock.getMonth() + 1).padStart(2, "0")}-${String(clock.getDate()).padStart(2, "0")}`;
  const monthRecords = attendanceQuery.data?.records ?? [];
  const todayRecord =
    todayAttendanceQuery.data?.record ??
    monthRecords.find((row) => row.date.slice(0, 10) === todayKey) ??
    null;
  const todayPunches = todayRecord?.punches ?? [];
  const isLiveBiometric = todayAttendanceQuery.data?.source === "BIOMETRIC";
  const jsDay = clock.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  const weeklyOff = (assignedShift?.offDays ?? [6, 7]).includes(isoDay);
  const todayManagedHolidaysQuery = useManagedHolidays({
    from: todayKey,
    to: todayKey,
  });
  const isTodayHoliday = useMemo(() => {
    if (todayRecord?.status === "HOLIDAY") return true;
    if (isSriLankaHoliday(todayKey)) return true;
    return (todayManagedHolidaysQuery.data ?? []).some((holiday) =>
      isHolidayVisibleForStaff(holiday, user),
    );
  }, [todayKey, todayManagedHolidaysQuery.data, todayRecord?.status, user]);
  const isOffDay =
    todayAttendanceQuery.data?.isOffDay ?? (weeklyOff || isTodayHoliday);
  const offDayWorkApproved = Boolean(todayAttendanceQuery.data?.offDayWorkApproved);
  const closedOffDay = Boolean(isOffDay) && !offDayWorkApproved;
  const closedHoliday = closedOffDay && isTodayHoliday;

  const otConfirmationMinutes = todayRecord?.otConfirmationMinutes ?? 20;
  const tentativeOutDate = todayRecord?.tentativeOutAt
    ? new Date(todayRecord.tentativeOutAt)
    : null;
  const confirmedOutDate = todayRecord?.confirmedOutAt
    ? new Date(todayRecord.confirmedOutAt)
    : null;
  const tentativeElapsed =
    todayRecord?.otStatus === "TENTATIVE_OUT" &&
    tentativeOutDate !== null &&
    now !== null &&
    now.getTime() - tentativeOutDate.getTime() >= otConfirmationMinutes * 60_000;
  const isConfirmedOut =
    todayRecord?.otStatus === "CONFIRMED_OUT" || tentativeElapsed;
  const isTentativeOut =
    todayRecord?.otStatus === "TENTATIVE_OUT" && !tentativeElapsed;
  const isStillWorking =
    !isConfirmedOut &&
    !isTentativeOut &&
    (todayRecord?.otStatus === "STILL_WORKING" || Boolean(todayRecord?.isCurrentlyIn));
  const effectiveConfirmedOutDate = isConfirmedOut
    ? (confirmedOutDate ?? tentativeOutDate)
    : null;
  const confirmedOutMins = effectiveConfirmedOutDate
    ? effectiveConfirmedOutDate.getHours() * 60 +
      effectiveConfirmedOutDate.getMinutes() +
      effectiveConfirmedOutDate.getSeconds() / 60
    : null;
  const displayedOt =
    isConfirmedOut && confirmedOutMins !== null
      ? getOtCycle(confirmedOutMins, shiftEndMins)
      : ot;
  const confirmedOtHours =
    isConfirmedOut && todayRecord
      ? todayRecord.otHours
      : displayedOt.otHours;
  const tentativeRemainingMins =
    isTentativeOut && tentativeOutDate && now
      ? Math.max(
          0,
          otConfirmationMinutes -
            (now.getTime() - tentativeOutDate.getTime()) / 60_000,
        )
      : 0;
  const usualExit = useMemo(() => {
    const minutes = monthRecords
      .map((row) => row.checkOut)
      .filter((value): value is string => Boolean(value))
      .map((iso) => {
        const date = new Date(iso);
        return date.getHours() * 60 + date.getMinutes();
      });
    if (minutes.length < 3) return null;
    const average = Math.round(minutes.reduce((sum, value) => sum + value, 0) / minutes.length);
    return formatMinutesAsClock(average);
  }, [monthRecords]);

  return (
    <div className="mx-auto max-w-7xl">
      {/* Top: greeting + compact quick actions (stack on mobile) */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 shrink">
          <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">
            {now
              ? now.toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })
              : "Today"}
          </p>
          <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {firstName
              ? `Good day, ${firstName}`
              : displayName
                ? `Good day, ${displayName}`
                : "Good day"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:max-w-[min(100%,36rem)] sm:justify-end">
          {actions.map((a, i) => (
            <motion.button
              key={a.label}
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              initial={mounted ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.05 + i * 0.03 } }}
              onClick={() => {
                if (a.href) router.push(a.href);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-200",
                "hover:scale-[1.02] active:scale-[0.98]",
                a.primary
                  ? "border-transparent bg-navy text-navy-foreground shadow-sm hover:opacity-90 dark:bg-gold dark:text-gold-foreground"
                  : "border-slate-200/80 bg-white/90 text-slate-700 backdrop-blur-md hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-900",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md",
                  a.primary ? "bg-white/15 text-gold dark:bg-black/10 dark:text-gold-foreground" : a.tone,
                )}
              >
                <a.icon className="size-3.5" />
              </span>
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap sm:text-xs">
                {a.label}
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Shift / predictor / attendance */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card dark delay={0} className={closedOffDay ? "opacity-55 grayscale" : undefined}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs tracking-wider uppercase opacity-70">
              <Clock className="size-3.5" /> Working Shift
            </span>
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold text-gold-foreground">
              {closedHoliday
                ? "Holiday"
                : closedOffDay
                  ? "Off day"
                  : user
                    ? STAFF_TYPE_LABELS[user.staffType]
                    : "Staff"}
            </span>
          </div>
          <div className="mt-6 text-3xl font-semibold tracking-tight">
            {closedHoliday
              ? "Holiday"
              : closedOffDay
                ? "Off day"
                : `${shiftStartLabel} – ${shiftEndLabel}`}
          </div>
          <p className="mt-1 text-sm opacity-70">
            {closedHoliday ? (
              <>
                If you want to work,{" "}
                <Link
                  href="/attendance#off-day-holiday-work"
                  className="font-medium underline underline-offset-2 hover:opacity-90"
                >
                  apply for holiday work request
                </Link>
              </>
            ) : closedOffDay ? (
              "This is a non-working day. Apply for off-day work if you need to come in."
            ) : (
                <>
                  {assignedShift?.name ? `${assignedShift.name} · ` : null}
                  {workingDaysLabel}
                </>
              )}
          </p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-navy-foreground/15">
            <motion.div
              className="h-full bg-gold"
              initial={{ width: 0 }}
              animate={{ width: `${closedOffDay ? 0 : pct * 100}%` }}
              transition={{ duration: 1 }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[11px] opacity-60">
            {closedOffDay ? (
              <span>No shift progress today</span>
            ) : (
              <>
                <span>{shiftStartShort}</span>
                <span>{Math.round(pct * 100)}% of shift</span>
                <span>{shiftEndShort}</span>
              </>
            )}
          </div>
        </Card>

        <Card delay={0.05} className={closedOffDay ? "opacity-55 grayscale" : undefined}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {closedHoliday
                ? "Holiday"
                : closedOffDay
                  ? "Off day"
                  : ot.inOt
                    ? "Overtime cycle"
                    : "Time-to-Leave Predictor"}
            </span>
            {!closedOffDay ? (
              isConfirmedOut && ot.inOt ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                  Confirmed out
                </span>
              ) : isTentativeOut && ot.inOt ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  Tentative out
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span className="size-1.5 animate-pulse rounded-full bg-success" />{" "}
                  {ot.inOt && isStillWorking ? "Still working" : "Live"}
                </span>
              )
            ) : null}
          </div>
          {closedOffDay ? (
            <div className="mt-8 text-center">
              <p className="text-2xl font-semibold tracking-tight text-slate-700 dark:text-slate-200">
                Rest day
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Overtime cycle and leave countdown stay closed unless off-day work is approved.
              </p>
            </div>
          ) : ot.inOt ? (
            isConfirmedOut ? (
              <>
                <div className="relative mt-3 flex flex-col items-center">
                  <Gauge
                    pct={confirmedOtHours > 0 ? 1 : 0}
                    arcClassName="stroke-emerald-500 dark:stroke-emerald-400"
                  />
                  <div className="absolute bottom-0 text-center">
                    <div className="text-2xl font-semibold tabular-nums text-foreground">
                      {formatOtHours(confirmedOtHours)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">Final OT credited</div>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Confirmed out</span>
                    <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {formatPunch(effectiveConfirmedOutDate?.toISOString() ?? todayRecord?.checkOut)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald-500 dark:bg-emerald-400"
                      style={{ width: confirmedOtHours > 0 ? "100%" : "0%" }}
                    />
                  </div>
                  <p className="text-center text-[11px] text-muted-foreground">
                    OT stopped after {otConfirmationMinutes}-min confirmation interval.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="relative mt-3 flex flex-col items-center">
                  <Gauge
                    pct={ot.cycleProgress}
                    arcClassName={
                      isTentativeOut
                        ? "stroke-amber-500 dark:stroke-amber-400"
                        : "stroke-[#0bfa02] dark:stroke-[#0bfa02]/90"
                    }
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
                    <span className="text-muted-foreground">
                      {isTentativeOut ? "Confirming out in" : "Next cycle in"}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {isTentativeOut ? fmt(tentativeRemainingMins) : fmt(ot.minsToNextCycle)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      className={cn(
                        "h-full rounded-full",
                        isTentativeOut
                          ? "bg-amber-500 dark:bg-amber-400"
                          : "bg-[#0bfa02] dark:bg-[#0bfa02]/90",
                      )}
                      initial={false}
                      animate={{ width: `${ot.cycleProgress * 100}%` }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                    />
                  </div>
                  <p className="text-center text-[11px] text-muted-foreground">
                    {isTentativeOut ? (
                      <>
                        Tentative out at{" "}
                        <span className="font-medium text-foreground">
                          {formatPunch(tentativeOutDate?.toISOString())}
                        </span>
                        {" · "}another punch within {otConfirmationMinutes}m continues OT
                      </>
                    ) : (
                      <>
                        Next cycle at{" "}
                        <span className="font-medium text-foreground">
                          {formatMinutesAsClock(ot.nextCycleAtMins)}
                        </span>
                        {" · "}30-min blocks from {shiftEndLabel}
                      </>
                    )}
                  </p>
                </div>
              </>
            )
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
                {usualExit ? (
                  <>
                    Usual exit{" "}
                    <span className="font-medium text-foreground">{usualExit}</span> from this
                    month&apos;s punches
                  </>
                ) : (
                  <>
                    Shift ends at{" "}
                    <span className="font-medium text-foreground">{shiftEndLabel}</span>
                  </>
                )}
              </p>
            </>
          )}
        </Card>

        <Card delay={0.1} className={closedOffDay ? "opacity-55 grayscale" : undefined}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Fingerprint className="size-4 text-steel dark:text-primary" /> Attendance
              {isLiveBiometric && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live
                </span>
              )}
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                todayRecord?.status === "PRESENT" &&
                  "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
                todayRecord?.status === "LATE" &&
                  "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
                todayRecord?.status === "ABSENT" &&
                  "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
                todayRecord?.status === "ON_LEAVE" &&
                  "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300",
                (!todayRecord || todayRecord.status === "HOLIDAY") &&
                  "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
              )}
            >
              {todayAttendanceQuery.isLoading && attendanceQuery.isLoading
                ? "Loading"
                : closedHoliday
                  ? todayRecord?.checkIn
                    ? "Holiday punch"
                    : "Holiday"
                  : closedOffDay
                    ? todayRecord?.checkIn
                      ? "Off-day punch"
                      : "Off day"
                  : todayRecord
                    ? isConfirmedOut
                      ? `${ATTENDANCE_STATUS_LABELS[todayRecord.status]} · Confirmed out`
                      : isTentativeOut
                        ? `${ATTENDANCE_STATUS_LABELS[todayRecord.status]} · Tentative out`
                        : isStillWorking
                          ? `${ATTENDANCE_STATUS_LABELS[todayRecord.status]} · Still working`
                          : ATTENDANCE_STATUS_LABELS[todayRecord.status]
                    : "No record today"}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <LogIn className="size-3" /> In-Time
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPunch(todayRecord?.checkIn)}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <LogOut className="size-3" /> Out-Time
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPunch(todayRecord?.checkOut)}
              </div>
            </div>
          </div>

          {todayPunches.length > 0 && (
            <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-border dark:bg-muted/30">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-medium">
                  Today&apos;s IN/OUT ({todayPunches.length})
                </span>
                <span className="flex items-center gap-2 tabular-nums">
                  {(todayRecord?.workedMinutes ?? 0) > 0 && (
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Worked {formatDurationMinutes(todayRecord?.workedMinutes)}
                    </span>
                  )}
                  {(todayRecord?.breakMinutes ?? 0) > 0 && (
                    <span className="font-medium text-amber-700 dark:text-amber-300">
                      Out {formatDurationMinutes(todayRecord?.breakMinutes)}
                    </span>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {todayPunches.slice(0, 6).map((punch, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === todayPunches.length - 1 && todayPunches.length >= 2;
                  return (
                    <span
                      key={`${punch.id}-${idx}`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums",
                        isFirst
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : isLast
                            ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                            : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300",
                      )}
                    >
                      {isFirst ? "First IN" : isLast ? "Last OUT" : `Mid #${idx}`}{" "}
                      {formatClock(punch.time)}
                    </span>
                  );
                })}
                {todayPunches.length > 6 && (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    +{todayPunches.length - 6} more
                  </span>
                )}
              </div>
            </div>
          )}

          {closedOffDay ? (
            <div className="mt-3 rounded-xl border border-dashed p-3">
              <p className="font-sans text-xs text-muted-foreground">
                {todayRecord?.checkIn
                  ? "Attendance was recorded on an off day. HR may ask for a note on My Attendance."
                  : "No overtime cycle on an off day."}
              </p>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TrendingUp className="size-3.5" /> Overtime today
                </span>
                <span className="font-semibold tabular-nums">
                  {todayRecord
                    ? todayRecord.otHours
                      ? formatOtHours(todayRecord.otHours)
                      : "—"
                    : ot.inOt
                      ? formatOtHours(ot.otHours)
                      : fmt(overtime)}
                </span>
              </div>
              {ot.inOt && (
                <p className="mt-1.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  {isConfirmedOut ? (
                    <>
                      Confirmed out at{" "}
                      <span className="font-medium text-emerald-700 dark:text-emerald-300">
                        {formatPunch(effectiveConfirmedOutDate?.toISOString() ?? todayRecord?.checkOut)}
                      </span>
                      {" · "}OT stopped
                    </>
                  ) : isTentativeOut ? (
                    <>
                      Tentative out at{" "}
                      <span className="font-medium text-amber-700 dark:text-amber-300">
                        {formatPunch(tentativeOutDate?.toISOString())}
                      </span>
                      {" · "}confirming in {fmt(tentativeRemainingMins)}
                    </>
                  ) : (
                    <>
                      Next cycle at{" "}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {formatMinutesAsClock(ot.nextCycleAtMins)}
                      </span>
                      {" · "}
                      {fmt(ot.minsToNextCycle)} left
                    </>
                  )}
                </p>
              )}
            </div>
          )}
          <Link href="/attendance" className="mt-3 inline-flex text-[11px] font-semibold text-steel hover:underline dark:text-primary">
            Open My Attendance
          </Link>
        </Card>
      </div>

      {/* Calendar higher up for better visibility */}
      <OverviewBookingCalendar />

      <ActivityContributionGraph />
      <ScotNewsSection />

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
                    {view === "HOD" ? formatStaffCardName(task.assignedTo) : "Due"} · {formatTaskDate(task.dueDate)}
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
    </div>
  );
}
