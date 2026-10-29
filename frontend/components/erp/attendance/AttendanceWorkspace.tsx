"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, Users } from "lucide-react";
import { PageHeader } from "@/components/erp/AppShell";
import { AttendanceCharts } from "@/components/erp/attendance/AttendanceCharts";
import { AttendanceTable } from "@/components/erp/attendance/AttendanceTable";
import { LeaveBalanceCards } from "@/components/erp/attendance/LeaveBalanceCards";
import { LeaveOverviewTable } from "@/components/erp/attendance/LeaveOverviewTable";
import { LeavePolicyCard } from "@/components/erp/attendance/LeavePolicyCard";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttendance } from "@/hooks/use-attendance";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useLeaveBalances, useLeaveOverview } from "@/hooks/use-leave";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { MONTH_LABELS } from "@/lib/attendance";
import { isAdminDashboard } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

const now = new Date();

export function AttendanceWorkspace() {
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const isAdmin = isAdminDashboard(view);
  const isEmployee = view === "EMPLOYEE";
  const usersQuery = useUsers();
  const [staffId, setStaffId] = useState<string>("");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<"attendance" | "leave">("attendance");

  const activeUsers = useMemo(
    () =>
      (usersQuery.data ?? []).filter(
        (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
      ),
    [usersQuery.data],
  );

  useEffect(() => {
    if (!isAdmin || staffId || activeUsers.length === 0) return;
    setStaffId(activeUsers[0].id);
  }, [activeUsers, isAdmin, staffId]);

  const userId = isEmployee ? (actor.user?.id ?? null) : staffId || null;
  const selectedStaff = activeUsers.find((user) => user.id === userId);
  const joinedYear = selectedStaff?.joinedAt
    ? new Date(selectedStaff.joinedAt).getFullYear()
    : actor.detail?.joinedAt
      ? new Date(actor.detail.joinedAt).getFullYear()
      : year - 1;
  const years = useMemo(() => {
    const start = Math.min(joinedYear, year, now.getFullYear() - 1);
    const list: number[] = [];
    for (let value = now.getFullYear(); value >= start; value -= 1) list.push(value);
    return list.length ? list : [now.getFullYear()];
  }, [joinedYear, year]);

  const attendanceQuery = useAttendance(userId, year, month);
  const leaveQuery = useLeaveBalances(userId, year);
  const overviewQuery = useLeaveOverview(year, isAdmin);
  const settingsQuery = useSettings();

  if (!ready) return <AttendanceSkeleton />;

  const title = isEmployee ? "My Attendance" : "Staff Attendance";
  const eyebrow = isEmployee ? "Employee" : "People";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={eyebrow} title={title}>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className="w-[220px] bg-white/80 dark:bg-card">
                <SelectValue placeholder="Select staff" />
              </SelectTrigger>
              <SelectContent>
                {activeUsers.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.fullName} {user.employeeId ? `(${user.employeeId})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger className="w-[110px] bg-white/80 dark:bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(month)} onValueChange={(value) => setMonth(Number(value))}>
            <SelectTrigger className="w-[140px] bg-white/80 dark:bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTH_LABELS.map((label, index) => (
                <SelectItem key={label} value={String(index + 1)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PageHeader>

      {isAdmin && (
        <div className="flex gap-2">
          <TabButton active={tab === "attendance"} onClick={() => setTab("attendance")} icon={Clock}>
            Attendance
          </TabButton>
          <TabButton active={tab === "leave"} onClick={() => setTab("leave")} icon={Users}>
            Leave balances
          </TabButton>
        </div>
      )}

      {isAdmin && tab === "leave" ? (
        overviewQuery.isLoading ? (
          <AttendanceSkeleton />
        ) : overviewQuery.isError ? (
          <ErrorState
            message={
              overviewQuery.error instanceof Error
                ? overviewQuery.error.message
                : "Could not load leave overview."
            }
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : (
          <LeaveOverviewTable rows={overviewQuery.data ?? []} />
        )
      ) : (
        <>
          {leaveQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-28 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70"
                />
              ))}
            </div>
          ) : leaveQuery.isError ? (
            <ErrorState
              message={
                leaveQuery.error instanceof Error
                  ? leaveQuery.error.message
                  : "Could not load leave balances."
              }
              onRetry={() => void leaveQuery.refetch()}
            />
          ) : (
            <LeaveBalanceCards
              joinedAt={leaveQuery.data?.user.joinedAt ?? selectedStaff?.joinedAt}
              balances={leaveQuery.data?.balances ?? []}
            />
          )}

          {attendanceQuery.isLoading ? (
            <AttendanceSkeleton />
          ) : attendanceQuery.isError ? (
            <ErrorState
              message={
                attendanceQuery.error instanceof Error
                  ? attendanceQuery.error.message
                  : "Could not load attendance."
              }
              onRetry={() => void attendanceQuery.refetch()}
            />
          ) : attendanceQuery.data ? (
            <>
              <SummaryStrip summary={attendanceQuery.data.summary} />
              <AttendanceCharts data={attendanceQuery.data} />
              <AttendanceTable
                key={`${userId}-${year}-${month}`}
                records={attendanceQuery.data.records}
              />
            </>
          ) : null}

          <LeavePolicyCard
            text={settingsQuery.data?.leavePolicyText}
            loading={settingsQuery.isLoading}
          />
        </>
      )}
    </div>
  );
}

function SummaryStrip({
  summary,
}: {
  summary: {
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    totalOtHours: number;
    offDayPunches: number;
  };
}) {
  const items = [
    { label: "Present", value: summary.present },
    { label: "Late", value: summary.late },
    { label: "Absent", value: summary.absent },
    { label: "On leave", value: summary.onLeave },
    { label: "OT hours", value: summary.totalOtHours.toFixed(1) },
    { label: "Off-day punches", value: summary.offDayPunches },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 shadow-sm dark:border-border dark:bg-card/90"
        >
          <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">{item.label}</p>
          <p className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Clock;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition-all hover:scale-[1.02] active:scale-[0.98]",
        active
          ? "border-[#071b3c] bg-[#071b3c] text-white dark:border-primary dark:bg-primary"
          : "border-slate-200 bg-white/80 text-slate-600 dark:border-border dark:bg-card dark:text-slate-300",
      )}
    >
      <Icon className="size-3.5" />
      {children}
    </button>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-center dark:border-border dark:bg-card/90">
      <p className="font-sans text-sm text-slate-600 dark:text-slate-300">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 h-9 rounded-lg bg-[#071b3c] px-4 text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] dark:bg-primary"
      >
        Retry
      </button>
    </div>
  );
}

function AttendanceSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-16 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
    </div>
  );
}
