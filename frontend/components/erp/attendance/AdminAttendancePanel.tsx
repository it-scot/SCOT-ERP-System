"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { AttendanceCharts } from "@/components/erp/attendance/AttendanceCharts";
import { AttendanceTable } from "@/components/erp/attendance/AttendanceTable";
import { LeaveBalanceCards } from "@/components/erp/attendance/LeaveBalanceCards";
import { LeavePolicyCard } from "@/components/erp/attendance/LeavePolicyCard";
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
import { downloadAttendancePdf } from "@/lib/attendance-report";
import { MONTH_LABELS, toAttendanceRegisterRecords } from "@/lib/attendance";

const ALL = "all";

export function AdminAttendancePanel({
  year,
  years,
  month,
  onYearChange,
  onMonthChange,
}: {
  year: number;
  years: number[];
  month: number;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
}) {
  const departmentsQuery = useDepartments();
  const usersQuery = useUsers();
  const settingsQuery = useSettings();
  const [departmentId, setDepartmentId] = useState(ALL);
  const [employeeId, setEmployeeId] = useState(ALL);
  const [exporting, setExporting] = useState(false);

  const departments = departmentsQuery.data ?? [];
  const allStaff = useMemo(
    () =>
      (usersQuery.data ?? []).filter(
        (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
      ),
    [usersQuery.data],
  );

  const employees = useMemo(() => {
    const scoped =
      departmentId === ALL
        ? allStaff
        : allStaff.filter((user) => user.departmentId === departmentId);
    return [...scoped].sort((a, b) => a.fullName.localeCompare(b.fullName));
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
      : (employees.find((user) => user.id === employeeId)?.fullName ?? "All employees");

  const registerRows = viewingAll
    ? (registerQuery.data?.records ?? [])
    : monthQuery.data
      ? toAttendanceRegisterRecords(monthQuery.data)
      : [];
  const summary = viewingAll ? registerQuery.data?.summary : monthQuery.data?.summary;
  const selectedStaff = employees.find((user) => user.id === employeeId);
  const dataLoading = viewingAll ? registerQuery.isLoading : monthQuery.isLoading;
  const dataError = viewingAll ? registerQuery.isError : monthQuery.isError;
  const dataErrorMessage = viewingAll
    ? registerQuery.error
    : monthQuery.error;
  const refetch = () => {
    if (viewingAll) void registerQuery.refetch();
    else void monthQuery.refetch();
  };

  const exportPdf = async () => {
    if (registerRows.length === 0) {
      toast.error("No attendance records to export");
      return;
    }
    setExporting(true);
    try {
      await downloadAttendancePdf({
        rows: registerRows,
        year,
        month,
        departmentLabel,
        employeeLabel,
      });
      toast.success("Staff attendance report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the PDF");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 xl:items-end">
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
                    {user.fullName}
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
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportPdf()}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#071b3c] px-4 text-sm font-medium text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 sm:col-span-2 xl:col-span-1 dark:bg-primary"
          >
            <Download className="size-3.5" />
            {exporting ? "Preparing PDF…" : "Download PDF"}
          </button>
        </div>
        <p className="mt-3 font-sans text-xs text-slate-500 dark:text-slate-400">
          {registerRows.length} rows · {MONTH_LABELS[month - 1]} {year}
          {departmentLabel !== "All departments" ? ` · ${departmentLabel}` : ""}
          {employeeLabel !== "All employees" ? ` · ${employeeLabel}` : ""}
        </p>
      </div>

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
          {!viewingAll && monthQuery.data ? <AttendanceCharts data={monthQuery.data} /> : null}
          <AttendanceTable
            key={`${departmentId}-${employeeId}-${year}-${month}`}
            records={registerRows}
            showStaff
            emptyTitle="No attendance records match these filters"
            emptyHint="Try another department, employee, or month."
          />
        </>
      )}

      <LeavePolicyCard
        text={settingsQuery.data?.leavePolicyText}
        loading={settingsQuery.isLoading}
      />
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
      <div className="h-80 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
    </div>
  );
}
