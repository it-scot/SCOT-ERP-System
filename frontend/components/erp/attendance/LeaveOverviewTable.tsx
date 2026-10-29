"use client";

import { toLeaveReportRows, type LeaveReportRow } from "@/lib/leave-report";
import type { LeaveOverviewRow } from "@/lib/leave";

export function LeaveOverviewTable({ rows }: { rows: LeaveOverviewRow[] }) {
  const tableRows = toLeaveReportRows(rows);

  if (tableRows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-12 text-center dark:border-border dark:bg-card/70">
        <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          No leave balances match these filters
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
          Try another department, employee, or year.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="overflow-x-auto">
        <table className="min-w-[860px] w-full text-left">
          <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Staff name</th>
              <th className="px-4 py-3 font-medium">Staff ID</th>
              <th className="px-4 py-3 font-medium">Department</th>
              <th className="px-4 py-3 font-medium">Joined date</th>
              <th className="px-4 py-3 font-medium">Annual</th>
              <th className="px-4 py-3 font-medium">Casual</th>
              <th className="px-4 py-3 font-medium">Comp-off</th>
            </tr>
          </thead>
          <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
            {tableRows.map((row) => (
              <LeaveRow key={row.id} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LeaveRow({ row }: { row: LeaveReportRow }) {
  return (
    <tr className="border-b border-slate-100 last:border-0 dark:border-border/60">
      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
      <td className="px-4 py-3 tabular-nums">{row.staffId}</td>
      <td className="px-4 py-3">{row.department}</td>
      <td className="px-4 py-3">{row.joined}</td>
      <td className="px-4 py-3 tabular-nums">{row.annual}</td>
      <td className="px-4 py-3 tabular-nums">{row.casual}</td>
      <td className="px-4 py-3 tabular-nums">{row.compOff}</td>
    </tr>
  );
}
