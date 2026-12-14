"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { LeaveOverviewTable } from "@/components/erp/attendance/LeaveOverviewTable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDepartments } from "@/hooks/use-departments";
import { useLeaveOverview } from "@/hooks/use-leave";
import { useSettings } from "@/hooks/use-settings";
import { downloadLeaveBalancesPdf } from "@/lib/leave-report";
import { formatStaffCardName } from "@/lib/users";

const ALL = "all";

export function LeaveBalancesPanel({
  year,
  years,
  onYearChange,
}: {
  year: number;
  years: number[];
  onYearChange: (year: number) => void;
}) {
  const departmentsQuery = useDepartments();
  const overviewQuery = useLeaveOverview(year);
  const settingsQuery = useSettings();
  const [departmentId, setDepartmentId] = useState(ALL);
  const [employeeId, setEmployeeId] = useState(ALL);
  const [exporting, setExporting] = useState(false);

  const departments = departmentsQuery.data ?? [];
  const allRows = overviewQuery.data ?? [];

  const employees = useMemo(() => {
    const scoped =
      departmentId === ALL
        ? allRows
        : allRows.filter((row) => row.user.department?.id === departmentId);
    return scoped
      .map((row) => row.user)
      .sort((a, b) => formatStaffCardName(a).localeCompare(formatStaffCardName(b)));
  }, [allRows, departmentId]);

  useEffect(() => {
    if (employeeId === ALL) return;
    if (!employees.some((user) => user.id === employeeId)) {
      setEmployeeId(ALL);
    }
  }, [employeeId, employees]);

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      const matchesDepartment =
        departmentId === ALL || row.user.department?.id === departmentId;
      const matchesEmployee = employeeId === ALL || row.user.id === employeeId;
      return matchesDepartment && matchesEmployee;
    });
  }, [allRows, departmentId, employeeId]);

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

  const exportPdf = async () => {
    if (filteredRows.length === 0) {
      toast.error("No leave balances to export");
      return;
    }
    setExporting(true);
    try {
      await downloadLeaveBalancesPdf({
        rows: filteredRows,
        year,
        departmentLabel,
        employeeLabel,
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("Leave balances report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the PDF");
    } finally {
      setExporting(false);
    }
  };

  if (overviewQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />;
  }

  if (overviewQuery.isError) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-center dark:border-border dark:bg-card/90">
        <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
          {overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : "Could not load leave overview."}
        </p>
        <button
          type="button"
          onClick={() => void overviewQuery.refetch()}
          className="btn-primary mt-4 h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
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
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportPdf()}
            className="btn-primary inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <Download className="size-3.5" />
            {exporting ? "Preparing PDF…" : "Download PDF"}
          </button>
        </div>
        <p className="mt-3 font-sans text-xs text-slate-500 dark:text-slate-400">
          {filteredRows.length} staff
          {departmentLabel !== "All departments" ? ` · ${departmentLabel}` : ""}
          {employeeLabel !== "All employees" ? ` · ${employeeLabel}` : ""}
        </p>
      </div>
      <LeaveOverviewTable rows={filteredRows} />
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
