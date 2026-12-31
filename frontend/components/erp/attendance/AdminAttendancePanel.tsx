"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Download, FileSpreadsheet, Filter } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AttendanceCharts } from "@/components/erp/attendance/AttendanceCharts";
import { AttendanceTable } from "@/components/erp/attendance/AttendanceTable";
import { OffDayWorkPanel } from "@/components/erp/attendance/OffDayWorkPanel";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { LeaveBalanceCards } from "@/components/erp/attendance/LeaveBalanceCards";
import { SummaryStrip } from "@/components/erp/attendance/SummaryStrip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttendance, useAttendanceRegister } from "@/hooks/use-attendance";
import { useDepartments } from "@/hooks/use-departments";
import { useLeaveBalances } from "@/hooks/use-leave";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { formatStaffCardName, isInactiveStaff } from "@/lib/users";
import { downloadAttendanceExcel } from "@/lib/attendance-excel";
import { downloadAttendancePdf } from "@/lib/attendance-report";
import {
  formatClock,
  isActionableLeaveDiscrepancy,
  MONTH_LABELS,
  toAttendanceRegisterRecords,
  type AttendanceRegisterStaff,
} from "@/lib/attendance";

const ALL = "all";

type AttendanceRowFilter =
  | "all"
  | "leave_discrepancies"
  | "present_during_leave"
  | "late_after_leave"
  | "adjusted_on_time"
  | "late"
  | "off_day"
  | "absent";

export function AdminAttendancePanel({
  year,
  years,
  month,
  onYearChange,
  onMonthChange,
  highlightDate,
  highlightFocus,
}: {
  year: number;
  years: number[];
  month: number;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  highlightDate?: string | null;
  highlightFocus?: string | null;
}) {
  const actor = useDashboardActor();
  const departmentsQuery = useDepartments();
  const usersQuery = useUsers();
  const settingsQuery = useSettings();
  const canAskReason = actor.user?.role === "HR" || actor.user?.role === "DI";
  const [departmentId, setDepartmentId] = useState(ALL);
  const [employeeId, setEmployeeId] = useState(ALL);
  const [rowFilter, setRowFilter] = useState<AttendanceRowFilter>("all");
  const [exporting, setExporting] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const departments = departmentsQuery.data ?? [];
  const allStaff = useMemo(
    () =>
      (usersQuery.data ?? []).filter((user) => !isInactiveStaff(user)),
    [usersQuery.data],
  );

  const employees = useMemo(() => {
    const scoped =
      departmentId === ALL
        ? allStaff
        : allStaff.filter((user) => user.departmentId === departmentId);
    return [...scoped].sort((a, b) =>
      formatStaffCardName(a).localeCompare(formatStaffCardName(b)),
    );
  }, [allStaff, departmentId]);

  useEffect(() => {
    if (employeeId === ALL) return;
    if (!employees.some((user) => user.id === employeeId)) {
      setEmployeeId(ALL);
    }
  }, [employeeId, employees]);

  const viewingAll = employeeId === ALL;
  const monthQuery = useAttendance(viewingAll ? null : employeeId, year, month);
  const leaveQuery = useLeaveBalances(viewingAll ? null : employeeId, year);
  const registerQuery = useAttendanceRegister(
    year,
    month,
    { departmentId: departmentId === ALL ? undefined : departmentId },
    viewingAll,
  );

  const departmentLabel =
    departmentId === ALL
      ? "All departments"
      : (departments.find((department) => department.id === departmentId)?.name ?? "All departments");
  const employeeLabel =
    employeeId === ALL
      ? "All employees"
      : (() => {
          const picked = employees.find((user) => user.id === employeeId);
          return picked ? formatStaffCardName(picked) : "All employees";
        })();

  const registerRows = useMemo(
    () =>
      viewingAll
        ? (registerQuery.data?.records ?? [])
        : monthQuery.data
          ? toAttendanceRegisterRecords(monthQuery.data)
          : [],
    [viewingAll, registerQuery.data?.records, monthQuery.data],
  );

  const leaveDiscrepancyCount = useMemo(
    () =>
      registerRows.filter(
        (row) =>
          isActionableLeaveDiscrepancy(row.leaveDiscrepancy) ||
          Boolean(row.isLeavePunch),
      ).length,
    [registerRows],
  );

  const absentCount = useMemo(
    () => registerRows.filter((row) => row.status === "ABSENT").length,
    [registerRows],
  );

  const filteredRows = useMemo(() => {
    if (rowFilter === "all") return registerRows;
    return registerRows.filter((row) => {
      switch (rowFilter) {
        case "leave_discrepancies":
          return (
            isActionableLeaveDiscrepancy(row.leaveDiscrepancy) ||
            Boolean(row.isLeavePunch)
          );
        case "present_during_leave":
          return (
            row.leaveDiscrepancy === "PRESENT_DURING_APPROVED_LEAVE" ||
            row.leaveDiscrepancy === "PRESENT_DURING_PENDING_LEAVE" ||
            Boolean(row.isLeavePunch)
          );
        case "late_after_leave":
          return (
            row.leaveDiscrepancy === "LATE_AFTER_APPROVED_LEAVE" ||
            row.leaveDiscrepancy === "LATE_AFTER_PENDING_LEAVE"
          );
        case "adjusted_on_time":
          return row.leaveDiscrepancy === "ON_TIME_ADJUSTED_SCHEDULE";
        case "late":
          return row.status === "LATE" || row.lateMinutes > 0;
        case "off_day":
          return Boolean(row.isOffDayPunch);
        case "absent":
          return row.status === "ABSENT";
      }
    });
  }, [registerRows, rowFilter]);

  const summary = viewingAll ? registerQuery.data?.summary : monthQuery.data?.summary;
  const selectedStaff = employees.find((user) => user.id === employeeId);
  const dataLoading = viewingAll ? registerQuery.isLoading : monthQuery.isLoading;
  const dataError = viewingAll ? registerQuery.isError : monthQuery.isError;
  const dataErrorMessage = viewingAll ? registerQuery.error : monthQuery.error;
  const refetch = () => {
    if (viewingAll) void registerQuery.refetch();
    else void monthQuery.refetch();
  };

  const exportPdf = async () => {
    if (filteredRows.length === 0) {
      toast.error("No attendance records to export");
      return;
    }
    setExporting(true);
    try {
      await downloadAttendancePdf({
        rows: filteredRows,
        year,
        month,
        departmentLabel,
        employeeLabel,
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("Staff attendance report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the PDF");
    } finally {
      setExporting(false);
    }
  };

  const exportExcel = async () => {
    const excelStaff: AttendanceRegisterStaff[] = viewingAll
      ? (registerQuery.data?.staff ??
          employees.map((user) => ({
            id: user.id,
            fullName: user.fullName,
            firstName: user.firstName,
            lastName: user.lastName,
            employeeId: user.employeeId,
            department: user.department
              ? { id: user.department.id, name: user.department.name }
              : null,
            workSchedules: [],
          })))
      : monthQuery.data?.user
        ? [
            {
              id: monthQuery.data.user.id,
              fullName: monthQuery.data.user.fullName,
              firstName: monthQuery.data.user.firstName,
              lastName: monthQuery.data.user.lastName,
              employeeId: monthQuery.data.user.employeeId,
              department: monthQuery.data.user.department
                ? {
                    id: monthQuery.data.user.department.id,
                    name: monthQuery.data.user.department.name,
                  }
                : null,
              workSchedules: monthQuery.data.user.workSchedules ?? [],
            },
          ]
        : [];

    if (excelStaff.length === 0) {
      toast.error("No employees match the selected filters");
      return;
    }

    setExportingExcel(true);
    try {
      await downloadAttendanceExcel({
        staff: excelStaff,
        rows: registerRows,
        year,
        month,
        departmentLabel,
        employeeLabel,
      });
      toast.success("Attendance Excel sheet downloaded");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate the Excel sheet",
      );
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="space-y-5">
      <OffDayWorkPanel canApply={false} canDecide={canAskReason} />
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-border dark:bg-card/90"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
              <Filter className="size-4" />
            </span>
            <div>
              <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Filters
              </h2>
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                {filteredRows.length}
                {rowFilter !== "all" ? ` of ${registerRows.length}` : ""} rows · {MONTH_LABELS[month - 1]} {year}
                {departmentLabel !== "All departments" ? ` · ${departmentLabel}` : ""}
                {employeeLabel !== "All employees" ? ` · ${employeeLabel}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {absentCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setRowFilter((prev) => (prev === "absent" ? "all" : "absent"))
                }
                className={
                  rowFilter === "absent"
                    ? "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-600 bg-rose-600 px-3 text-xs font-semibold text-white shadow-xs transition-all hover:bg-rose-700"
                    : "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800 transition-all hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80"
                }
              >
                <AlertTriangle className="size-3.5 shrink-0" />
                {absentCount} Absent
              </button>
            )}
            {leaveDiscrepancyCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setRowFilter((prev) =>
                    prev === "leave_discrepancies" ? "all" : "leave_discrepancies",
                  )
                }
                className={
                  rowFilter === "leave_discrepancies"
                    ? "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-fuchsia-600 bg-fuchsia-600 px-3 text-xs font-semibold text-white shadow-xs transition-all hover:bg-fuchsia-700"
                    : "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-fuchsia-300 bg-fuchsia-50 px-3 text-xs font-semibold text-fuchsia-800 transition-all hover:bg-fuchsia-100 dark:border-fuchsia-800 dark:bg-fuchsia-950/50 dark:text-fuchsia-200 dark:hover:bg-fuchsia-950/80"
                }
              >
                <AlertTriangle className="size-3.5 shrink-0" />
                {leaveDiscrepancyCount} Leave Discrepanc
                {leaveDiscrepancyCount === 1 ? "y" : "ies"}
              </button>
            )}
            {(viewingAll ? registerQuery.data?.source : monthQuery.data?.source) === "BIOMETRIC" && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live Biometric
                {(viewingAll ? registerQuery.data?.lastSyncedAt : monthQuery.data?.lastSyncedAt)
                  ? ` · ${formatClock(viewingAll ? registerQuery.data?.lastSyncedAt : monthQuery.data?.lastSyncedAt)}`
                  : ""}
              </span>
            )}
            <button
              type="button"
              disabled={exportingExcel || dataLoading}
              onClick={() => void exportExcel()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-600 px-3.5 text-sm font-medium text-white shadow-sm transition-all hover:scale-[1.02] hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer dark:border-emerald-500/40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <FileSpreadsheet className="size-3.5" />
              {exportingExcel ? "Preparing Excel…" : "Download Excel"}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void exportPdf()}
              className="btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <Download className="size-3.5" />
              {exporting ? "Preparing PDF…" : "Download PDF"}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <FilterField label="Department">
            <Select
              value={departmentId}
              onValueChange={(value) => {
                setDepartmentId(value);
                setEmployeeId(ALL);
              }}
            >
              <SelectTrigger className="w-full bg-card">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All departments</SelectItem>
                {departments.map((department) => (
                  <SelectItem key={department.id} value={department.id}>
                    {department.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Employee">
            <Select value={employeeId} onValueChange={setEmployeeId}>
              <SelectTrigger className="w-full bg-card">
                <SelectValue placeholder="All employees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All employees</SelectItem>
                {employees.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {formatStaffCardName(user)}
                    {user.employeeId ? ` (${user.employeeId})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Year">
            <Select value={String(year)} onValueChange={(value) => onYearChange(Number(value))}>
              <SelectTrigger className="w-full bg-card">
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
          </FilterField>
          <FilterField label="Month">
            <Select value={String(month)} onValueChange={(value) => onMonthChange(Number(value))}>
              <SelectTrigger className="w-full bg-card">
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
          </FilterField>
          <FilterField label="Scenario / Discrepancy">
            <Select
              value={rowFilter}
              onValueChange={(value) => setRowFilter(value as AttendanceRowFilter)}
            >
              <SelectTrigger className="w-full bg-card">
                <SelectValue placeholder="All records" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All records</SelectItem>
                <SelectItem value="leave_discrepancies">
                  Leave discrepancies ({leaveDiscrepancyCount})
                </SelectItem>
                <SelectItem value="present_during_leave">
                  Present during full-day leave
                </SelectItem>
                <SelectItem value="late_after_leave">
                  Late arrival after time-based leave
                </SelectItem>
                <SelectItem value="adjusted_on_time">
                  On time (adjusted schedule)
                </SelectItem>
                <SelectItem value="late">All late arrivals</SelectItem>
                <SelectItem value="off_day">Off-day punches</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        </div>
      </motion.div>

      {!viewingAll &&
        (leaveQuery.isLoading ? (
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
            year={year}
          />
        ))}

      {dataLoading ? (
        <AttendanceSkeleton />
      ) : dataError ? (
        <ErrorState
          message={
            dataErrorMessage instanceof Error
              ? dataErrorMessage.message
              : "Could not load attendance."
          }
          onRetry={refetch}
        />
      ) : (
        <>
          {summary ? <SummaryStrip summary={summary} /> : null}
          {summary ? (
            <AttendanceCharts
              year={year}
              month={month}
              summary={summary}
              dailyTrend={viewingAll ? undefined : monthQuery.data?.dailyTrend}
              yearTrend={viewingAll ? undefined : monthQuery.data?.yearTrend}
              records={viewingAll ? registerRows : undefined}
            />
          ) : null}
          <AttendanceTable
            key={`${departmentId}-${employeeId}-${year}-${month}-${rowFilter}`}
            records={filteredRows}
            showStaff
            canAskReason={canAskReason}
            actorUserId={actor.user?.id}
            actorRole={actor.user?.role}
            highlightDate={highlightDate}
            highlightFocus={highlightFocus}
            emptyTitle="No attendance records match these filters"
            emptyHint="Try another department, employee, scenario filter, or month to see punch data."
          />
        </>
      )}
    </div>
  );
}

function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {label}
      </span>
      {children}
    </label>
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
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
        <div className="h-72 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
    </div>
  );
}
