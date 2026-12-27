"use client";

import { FileSpreadsheet, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AttendanceTable } from "@/components/erp/attendance/AttendanceTable";
import { SummaryStrip } from "@/components/erp/attendance/SummaryStrip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCoworkerAttendance } from "@/hooks/use-attendance";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { MONTH_LABELS, type AttendanceRegisterStaff } from "@/lib/attendance";
import { downloadAttendanceExcel } from "@/lib/attendance-excel";
import { formatStaffCardName } from "@/lib/users";

const ALL = "all";

function coworkerCaption(role: string) {
  if (role === "HOD" || role === "DEPUTY_HOD") {
    return "Punch times for people you supervise and your department.";
  }
  if (role === "COO") {
    return "Punch times for people you supervise and the Heads of Department.";
  }
  return "Punch times for people you supervise.";
}

export function CoworkerAttendancePanel({
  year,
  month,
  highlightDate,
  highlightFocus,
}: {
  year: number;
  month: number;
  highlightDate?: string | null;
  highlightFocus?: string | null;
}) {
  const actor = useDashboardActor();
  const [employeeId, setEmployeeId] = useState(ALL);
  const [exporting, setExporting] = useState(false);
  const query = useCoworkerAttendance(
    actor.user?.id ?? null,
    actor.user?.role ?? null,
    year,
    month,
    Boolean(actor.user && !actor.user.isSystemAdmin),
  );

  const staff = query.data?.staff ?? [];
  const selectedId = staff.some((person) => person.id === employeeId) ? employeeId : ALL;
  const visibleStaff = useMemo(
    () =>
      selectedId === ALL ? staff : staff.filter((person) => person.id === selectedId),
    [selectedId, staff],
  );
  const records = useMemo(() => {
    const rows = query.data?.records ?? [];
    if (selectedId === ALL) return rows;
    return rows.filter((row) => row.userId === selectedId);
  }, [selectedId, query.data?.records]);
  const summary = useMemo(() => {
    if (selectedId === ALL) return query.data?.summary;
    return {
      present: records.filter((row) => row.status === "PRESENT").length,
      late: records.filter((row) => row.status === "LATE").length,
      absent: records.filter((row) => row.status === "ABSENT").length,
      onLeave: records.filter((row) => row.status === "ON_LEAVE").length,
      totalOtHours: records.reduce((sum, row) => sum + row.otHours, 0),
      offDayPunches: records.filter((row) => row.isOffDayPunch).length,
    };
  }, [selectedId, query.data?.summary, records]);
  const employeeLabel =
    selectedId === ALL
      ? "All coworkers"
      : formatStaffCardName(staff.find((person) => person.id === selectedId) ?? { fullName: "Coworker" });

  if (!actor.user || actor.user.isSystemAdmin) return null;
  if (query.isLoading) {
    return (
      <div className="h-40 animate-pulse rounded-2xl bg-white/70 dark:bg-card/70" />
    );
  }
  if (query.isError) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-center dark:border-border dark:bg-card/90">
        <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
          {query.error instanceof Error
            ? query.error.message
            : "Could not load coworker attendance."}
        </p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="btn-primary mt-4 h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!query.data?.canView || staff.length === 0) return null;

  const exportExcel = async () => {
    if (visibleStaff.length === 0) {
      toast.error("No coworkers match this filter");
      return;
    }
    setExporting(true);
    try {
      await downloadAttendanceExcel({
        staff: visibleStaff as AttendanceRegisterStaff[],
        rows: records,
        year,
        month,
        departmentLabel: "Coworkers",
        employeeLabel,
      });
      toast.success("Coworker attendance Excel sheet downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the Excel sheet");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-border dark:bg-card/90">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#071b3c]/10 text-[#071b3c] dark:bg-primary/15 dark:text-primary">
              <Users className="size-4" />
            </span>
            <div>
              <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                My coworkers attendance
              </h2>
              <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
                {coworkerCaption(actor.user.role)} {MONTH_LABELS[month - 1]} {year} ·{" "}
                {visibleStaff.length} {visibleStaff.length === 1 ? "person" : "people"}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Select value={selectedId} onValueChange={setEmployeeId}>
              <SelectTrigger className="w-full bg-white/80 sm:w-[240px] dark:bg-card">
                <SelectValue placeholder="All coworkers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All coworkers</SelectItem>
                {staff.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {formatStaffCardName(person)}
                    {person.employeeId ? ` (${person.employeeId})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void exportExcel()}
              className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-600/30 bg-emerald-600 px-3.5 text-sm font-medium text-white shadow-sm transition-all hover:scale-[1.02] hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer sm:w-auto dark:border-emerald-500/40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <FileSpreadsheet className="size-3.5" />
              {exporting ? "Preparing Excel…" : "Download Excel"}
            </button>
          </div>
        </div>
      </div>

      {summary ? <SummaryStrip summary={summary} /> : null}
      <AttendanceTable
        key={`${actor.user.id}-${selectedId}-${year}-${month}`}
        records={records}
        showStaff
        highlightDate={highlightDate}
        highlightFocus={highlightFocus}
        emptyTitle="No coworker attendance for this month"
        emptyHint="Try another coworker or month."
      />
    </section>
  );
}
