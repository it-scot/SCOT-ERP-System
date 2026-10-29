"use client";

import { useMemo, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  ATTENDANCE_STATUS_LABELS,
  formatAttendanceDate,
  formatClock,
  formatHours,
  formatMinutes,
  type AttendanceRecord,
  type AttendanceRegisterRecord,
} from "@/lib/attendance";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;
type SortKey = "date" | "status" | "otHours" | "lateMinutes" | "name";

export function AttendanceTable({
  records,
  showStaff = false,
  emptyTitle = "No attendance records for this month",
  emptyHint = "Try another month, or check that dummy attendance has been seeded.",
}: {
  records: AttendanceRecord[] | AttendanceRegisterRecord[];
  showStaff?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sorted = useMemo(() => {
    const copy = [...records];
    copy.sort((a, b) => {
      if (sortKey === "name") {
        const left = staffName(a);
        const right = staffName(b);
        return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
      }
      const left = sortKey === "status" ? a.status : a[sortKey];
      const right = sortKey === "status" ? b.status : b[sortKey];
      if (typeof left === "string" && typeof right === "string") {
        return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
      }
      return sortDir === "asc"
        ? Number(left) - Number(right)
        : Number(right) - Number(left);
    });
    return copy;
  }, [records, sortDir, sortKey]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "date" ? "asc" : "desc");
    }
    setPage(1);
  };

  if (records.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
        <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          {emptyTitle}
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
          {emptyHint}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="overflow-x-auto">
        <table className={cn("w-full text-left", showStaff ? "min-w-[1080px]" : "min-w-[760px]")}>
          <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
            <tr>
              {showStaff && <Th onClick={() => toggleSort("name")}>Staff name</Th>}
              {showStaff && <Th>Staff ID</Th>}
              {showStaff && <Th>Department</Th>}
              <Th onClick={() => toggleSort("date")}>Date</Th>
              <Th>Check-in</Th>
              <Th>Check-out</Th>
              <Th onClick={() => toggleSort("lateMinutes")}>Late arrival</Th>
              <Th>Early leave</Th>
              <Th onClick={() => toggleSort("otHours")}>OT hours</Th>
              <Th onClick={() => toggleSort("status")}>Status</Th>
            </tr>
          </thead>
          <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
            {rows.map((row) => (
              <tr
                key={row.id}
                className={cn(
                  "border-b border-slate-100 last:border-0 dark:border-border/60",
                  row.isOffDayPunch &&
                    "bg-amber-50/90 dark:bg-amber-950/35 border-l-4 border-l-[#f4b700]",
                )}
              >
                {showStaff && (
                  <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-900 dark:text-slate-100">
                    {staffName(row)}
                  </td>
                )}
                {showStaff && (
                  <td className="px-4 py-3 tabular-nums">{staffId(row)}</td>
                )}
                {showStaff && <td className="px-4 py-3">{staffDepartment(row)}</td>}
                <td className="px-4 py-3 whitespace-nowrap">
                  <div>{formatAttendanceDate(row.date)}</div>
                  {row.isOffDayPunch && (
                    <p className="font-sans text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Punch on non-working day
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 tabular-nums">{formatClock(row.checkIn)}</td>
                <td className="px-4 py-3 tabular-nums">{formatClock(row.checkOut)}</td>
                <td className="px-4 py-3 tabular-nums">{formatMinutes(row.lateMinutes)}</td>
                <td className="px-4 py-3 tabular-nums">{formatMinutes(row.earlyLeaveMinutes)}</td>
                <td className="px-4 py-3 tabular-nums">
                  {formatHours(row.otHours)}
                  {row.isDoubleOt && row.otHours > 0 && (
                    <span className="ml-1 font-sans text-[10px] text-amber-700 dark:text-amber-300">
                      2×
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={ATTENDANCE_STATUS_LABELS[row.status]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-4 py-3 dark:border-border">
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
          {sorted.length} rows · gold rows are punches on a non-working day
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="h-8 rounded-lg border px-3 text-xs disabled:opacity-40 dark:border-border"
          >
            Previous
          </button>
          <span className="font-sans text-xs text-slate-500">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((value) => value + 1)}
            className="h-8 rounded-lg border px-3 text-xs disabled:opacity-40 dark:border-border"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

function staffOf(row: AttendanceRecord | AttendanceRegisterRecord) {
  return "user" in row ? row.user : null;
}

function staffName(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.fullName ?? "—";
}

function staffId(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.employeeId ?? "—";
}

function staffDepartment(row: AttendanceRecord | AttendanceRegisterRecord) {
  return staffOf(row)?.department?.name ?? "Unassigned";
}

function Th({
  children,
  onClick,
}: {
  children: string;
  onClick?: () => void;
}) {
  if (!onClick) {
    return <th className="px-4 py-3 font-medium">{children}</th>;
  }
  return (
    <th className="px-4 py-3 font-medium">
      <button type="button" onClick={onClick} className="hover:text-slate-800 dark:hover:text-slate-200">
        {children}
      </button>
    </th>
  );
}
