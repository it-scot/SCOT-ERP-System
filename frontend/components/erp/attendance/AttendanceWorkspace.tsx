"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Clock, Users } from "lucide-react";
import { PageHeader } from "@/components/erp/AppShell";
import { AdminAttendancePanel } from "@/components/erp/attendance/AdminAttendancePanel";
import { CoworkerAttendancePanel } from "@/components/erp/attendance/CoworkerAttendancePanel";
import { AttendanceCharts } from "@/components/erp/attendance/AttendanceCharts";
import { AttendanceTable } from "@/components/erp/attendance/AttendanceTable";
import { OffDayWorkPanel } from "@/components/erp/attendance/OffDayWorkPanel";
import { LeaveBalanceCards } from "@/components/erp/attendance/LeaveBalanceCards";
import { LeaveBalancesPanel } from "@/components/erp/attendance/LeaveBalancesPanel";
import { LeavePolicyDownloadButton } from "@/components/erp/attendance/LeavePolicyCard";
import { SummaryStrip } from "@/components/erp/attendance/SummaryStrip";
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
import { useLeaveBalances } from "@/hooks/use-leave";
import { useSettings } from "@/hooks/use-settings";
import { formatClock, MONTH_LABELS } from "@/lib/attendance";
import { canAccessEmployeeSelfService, isAdminDashboard } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

const now = new Date();

export function AttendanceWorkspace() {
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const searchParams = useSearchParams();
  const rawDateParam = searchParams.get("date");
  const highlightDate =
    rawDateParam && /^\d{4}-\d{2}-\d{2}$/.test(rawDateParam) ? rawDateParam : null;
  const highlightFocus = searchParams.get("focus");
  const isAdmin = isAdminDashboard(view);
  const isPersonal = canAccessEmployeeSelfService(view) && !isAdmin;
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<"attendance" | "leave">("attendance");

  useEffect(() => {
    if (!highlightDate) return;
    const [y, m] = highlightDate.split("-").map(Number);
    if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
      setYear(y);
      setMonth(m);
      setTab("attendance");
    }
  }, [highlightDate, highlightFocus]);

  const userId = isPersonal ? (actor.user?.id ?? null) : null;
  const joinedYear = actor.detail?.joinedAt
    ? new Date(actor.detail.joinedAt).getFullYear()
    : year - 1;
  const years = useMemo(() => {
    const start = Math.min(joinedYear, year, now.getFullYear() - 1);
    const list: number[] = [];
    for (let value = now.getFullYear(); value >= start; value -= 1) list.push(value);
    return list.length ? list : [now.getFullYear()];
  }, [joinedYear, year]);

  const leaveYears = useMemo(() => {
    const current = now.getFullYear();
    return [current, current - 1, current - 2];
  }, []);

  const attendanceQuery = useAttendance(userId, year, month);
  const leaveQuery = useLeaveBalances(userId, year);
  const settingsQuery = useSettings();

  if (!ready) return <AttendanceSkeleton />;

  const title = isPersonal ? "My Attendance" : "Staff Attendance";
  const eyebrow = isPersonal ? actor.workspace.eyebrow : "People";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={eyebrow} title={title}>
        {isPersonal && (
          <div className="flex flex-wrap items-center gap-2">
            {attendanceQuery.data?.source === "BIOMETRIC" && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live Biometric
                {attendanceQuery.data.lastSyncedAt
                  ? ` · ${formatClock(attendanceQuery.data.lastSyncedAt)}`
                  : ""}
              </span>
            )}
            <LeavePolicyDownloadButton
              pdfUrl={settingsQuery.data?.leavePolicyPdfUrl}
              fileName={settingsQuery.data?.leavePolicyFileName}
              loading={settingsQuery.isLoading}
            />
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
        )}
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
        <LeaveBalancesPanel year={year} years={leaveYears} onYearChange={setYear} />
      ) : isAdmin ? (
        <AdminAttendancePanel
          year={year}
          years={leaveYears}
          month={month}
          onYearChange={setYear}
          onMonthChange={setMonth}
          highlightDate={highlightDate}
          highlightFocus={highlightFocus}
        />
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
              joinedAt={leaveQuery.data?.user.joinedAt ?? actor.detail?.joinedAt}
              balances={leaveQuery.data?.balances ?? []}
            />
          )}

          <OffDayWorkPanel
            canApply={Boolean(actor.user && !actor.user.isSystemAdmin)}
            canDecide
          />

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
              <AttendanceCharts
                year={attendanceQuery.data.year}
                month={attendanceQuery.data.month}
                summary={attendanceQuery.data.summary}
                dailyTrend={attendanceQuery.data.dailyTrend}
                yearTrend={attendanceQuery.data.yearTrend}
              />
              <AttendanceTable
                key={`${userId}-${year}-${month}`}
                records={attendanceQuery.data.records}
                canSubmitNote
                actorUserId={actor.user?.id}
                actorRole={actor.user?.role}
                highlightDate={highlightDate}
                highlightFocus={highlightFocus}
              />
            </>
          ) : null}

          <CoworkerAttendancePanel key={actor.user?.id ?? "none"} year={year} month={month} />
        </>
      )}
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
        "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer",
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
        className="btn-primary mt-4 h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      >
        Retry
      </button>
    </div>
  );
}

function AttendanceSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
    </div>
  );
}
