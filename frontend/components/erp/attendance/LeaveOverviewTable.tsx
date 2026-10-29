"use client";

import { pickBalance, type LeaveOverviewRow } from "@/lib/leave";
import { formatProfileDate } from "@/lib/users";

export function LeaveOverviewTable({ rows }: { rows: LeaveOverviewRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-12 text-center dark:border-border dark:bg-card/70">
        <p className="font-sans text-sm text-slate-500">No leave balances for this year.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="overflow-x-auto">
        <table className="min-w-[720px] w-full text-left">
          <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Staff</th>
              <th className="px-4 py-3 font-medium">ID</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">Annual</th>
              <th className="px-4 py-3 font-medium">Casual</th>
              <th className="px-4 py-3 font-medium">Comp-off</th>
            </tr>
          </thead>
          <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
            {rows.map((row) => {
              const annual = pickBalance(row.balances, "ANNUAL");
              const casual = pickBalance(row.balances, "CASUAL");
              const comp = pickBalance(row.balances, "COMP_OFF");
              return (
                <tr key={row.user.id} className="border-b border-slate-100 last:border-0 dark:border-border/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{row.user.fullName}</div>
                    <div className="text-xs text-slate-500">{row.user.department?.name ?? "Unassigned"}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.user.employeeId ?? "—"}</td>
                  <td className="px-4 py-3">{formatProfileDate(row.user.joinedAt)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {Math.max(0, annual?.remaining ?? 0)}/{annual?.entitled ?? 0}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {Math.max(0, casual?.remaining ?? 0)}/{casual?.entitled ?? 0}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {Math.max(0, comp?.remaining ?? 0)}/{comp?.entitled ?? 0}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
