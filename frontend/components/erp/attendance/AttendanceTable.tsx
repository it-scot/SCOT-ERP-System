"use client";

import { motion } from "framer-motion";
import { CalendarX2, ChevronDown, ChevronRight, Clock, LogIn, LogOut } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  ATTENDANCE_STATUS_LABELS,
  formatAttendanceDate,
  formatClock,
  formatDurationMinutes,
  formatHours,
  formatMinutes,
  type AttendanceRecord,
  type AttendanceRegisterRecord,
} from "@/lib/attendance";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;
type SortKey = "date" | "status" | "otHours" | "lateMinutes" | "name";

export function AttendanceTable({
  records,
  showStaff = false,
  emptyTitle = "No attendance records for this month",
  emptyHint = "Try another month, or check that attendance has been recorded.",
}: {
  records: AttendanceRecord[] | AttendanceRegisterRecord[];
  showStaff?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
  const colSpan = showStaff ? 11 : 8;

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
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-dashed border-slate-200 bg-white/80 px-6 py-16 text-center shadow-sm backdrop-blur-md dark:border-border dark:bg-card/80"
      >
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-muted dark:text-slate-400">
          <CalendarX2 className="size-6" />
        </span>
        <p className="mt-4 font-sans text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
          {emptyTitle}
        </p>
        <p className="mx-auto mt-1.5 max-w-sm font-sans text-xs text-slate-500 dark:text-slate-400">
          {emptyHint}
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
    >
      <div className="overflow-x-auto">
        <table className={cn("w-full text-left", showStaff ? "min-w-[1160px]" : "min-w-[860px]")}>
          <thead className="border-b border-slate-200/80 bg-slate-50/90 text-xs text-slate-500 dark:border-border dark:bg-muted/50 dark:text-slate-400">
            <tr>
              {showStaff && <Th onClick={() => toggleSort("name")} active={sortKey === "name"} dir={sortDir}>Staff name</Th>}
              {showStaff && <Th>Staff ID</Th>}
              {showStaff && <Th>Department</Th>}
              <Th onClick={() => toggleSort("date")} active={sortKey === "date"} dir={sortDir}>Date</Th>
              <Th>Check-in</Th>
              <Th>Check-out</Th>
              <Th>In / Out Logs</Th>
              <Th onClick={() => toggleSort("lateMinutes")} active={sortKey === "lateMinutes"} dir={sortDir}>Late arrival</Th>
              <Th>Early leave</Th>
              <Th onClick={() => toggleSort("otHours")} active={sortKey === "otHours"} dir={sortDir}>OT hours</Th>
              <Th onClick={() => toggleSort("status")} active={sortKey === "status"} dir={sortDir}>Status</Th>
            </tr>
          </thead>
          <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
            {rows.map((row) => {
              const punches = row.punches ?? [];
              const hasPunches = punches.length > 0;
              const isExpanded = expandedId === row.id;
              const midCount = row.intermediateCount ?? Math.max(0, punches.length - (row.checkOut ? 2 : 1));

              return (
                <Fragment key={row.id}>
                  <tr
                    className={cn(
                      "border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/80 dark:border-border/60 dark:hover:bg-muted/30",
                      row.isOffDayPunch &&
                        "bg-amber-50/90 hover:bg-amber-50 dark:bg-amber-950/35 dark:hover:bg-amber-950/45 border-l-4 border-l-[#f4b700]",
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
                    <td className="px-4 py-3 whitespace-nowrap">
                      {hasPunches ? (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : row.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                            midCount > 0
                              ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/80"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-border dark:bg-muted/60 dark:text-slate-300",
                          )}
                        >
                          {isExpanded ? (
                            <ChevronDown className="size-3.5" />
                          ) : (
                            <ChevronRight className="size-3.5" />
                          )}
                          <span>{punches.length} punch{punches.length === 1 ? "" : "es"}</span>
                          {midCount > 0 && (
                            <span className="rounded-full bg-blue-600/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 dark:bg-blue-400/20 dark:text-blue-200">
                              +{midCount} mid
                            </span>
                          )}
                        </button>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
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

                  {isExpanded && hasPunches && (
                    <tr className="border-b border-slate-100 bg-slate-50/70 dark:border-border/60 dark:bg-muted/20">
                      <td colSpan={colSpan} className="px-4 py-3.5">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                              <Clock className="size-3.5 text-[#224c94] dark:text-primary" />
                              All IN / OUT punches ({punches.length})
                            </span>
                            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                              <span>
                                Worked:{" "}
                                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatDurationMinutes(row.workedMinutes)}
                                </strong>
                              </span>
                              {(row.breakMinutes ?? 0) > 0 && (
                                <span>
                                  Intermediate out:{" "}
                                  <strong className="font-semibold text-amber-700 dark:text-amber-300">
                                    {formatDurationMinutes(row.breakMinutes)}
                                  </strong>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {punches.map((punch, idx) => {
                              const isFirst = idx === 0;
                              const isLast = idx === punches.length - 1 && punches.length >= 2;
                              return (
                                <div
                                  key={`${punch.id}-${idx}`}
                                  className={cn(
                                    "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs",
                                    isFirst
                                      ? "border-emerald-200 bg-emerald-50/90 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                                      : isLast
                                        ? "border-amber-200 bg-amber-50/90 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300"
                                        : "border-blue-200 bg-blue-50/80 text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300",
                                  )}
                                >
                                  {isFirst ? (
                                    <LogIn className="size-3.5 shrink-0" />
                                  ) : isLast ? (
                                    <LogOut className="size-3.5 shrink-0" />
                                  ) : (
                                    <Clock className="size-3.5 shrink-0" />
                                  )}
                                  <span className="font-semibold">
                                    {isFirst ? "First IN" : isLast ? "Last OUT" : `Mid #${idx}`}
                                  </span>
                                  <span className="tabular-nums font-medium">
                                    {formatClock(punch.time)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/40 px-4 py-3 dark:border-border dark:bg-muted/20">
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
          {sorted.length} rows · click a punch pill to view intermediate IN/OUT logs · gold rows are non-working day punches
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="btn-outline h-8 rounded-lg px-3 text-xs disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="font-sans text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((value) => value + 1)}
            className="btn-outline h-8 rounded-lg px-3 text-xs disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function staffOf(row: AttendanceRecord | AttendanceRegisterRecord) {
  return "user" in row ? row.user : null;
}

function staffName(row: AttendanceRecord | AttendanceRegisterRecord) {
  const staff = staffOf(row);
  return staff ? formatStaffCardName(staff) : "—";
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
  active,
  dir,
}: {
  children: string;
  onClick?: () => void;
  active?: boolean;
  dir?: "asc" | "desc";
}) {
  if (!onClick) {
    return <th className="px-4 py-3 font-medium whitespace-nowrap">{children}</th>;
  }
  return (
    <th className="px-4 py-3 font-medium whitespace-nowrap">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer",
          active && "text-slate-900 dark:text-slate-100",
        )}
      >
        {children}
        {active ? <span className="text-[10px] opacity-70">{dir === "asc" ? "↑" : "↓"}</span> : null}
      </button>
    </th>
  );
}
