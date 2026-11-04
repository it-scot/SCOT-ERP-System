"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartmentReport } from "@/hooks/use-di-reports";
import { downloadDepartmentReportPdf } from "@/lib/di-report-pdf";
import {
  REPORT_SCOPE_LABELS,
  REPORT_SCOPES,
  type ReportScope,
} from "@/lib/di-reports";
import {
  formatLogDate,
  formatMinutesSpent,
  thisMonthRange,
  thisWeekRange,
  WORK_LOG_TYPE_LABELS,
} from "@/lib/work-logs";

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

const card =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

export function DiReportsWorkspace({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const month = thisMonthRange();
  const [preset, setPreset] = useState<"week" | "month" | "custom">("month");
  const [from, setFrom] = useState(month.from);
  const [to, setTo] = useState(month.to);
  const [type, setType] = useState<ReportScope>("BOTH");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!ready || embedded) return;
    if (view !== "DI") router.replace("/");
  }, [embedded, ready, router, view]);

  const applyPreset = (next: "week" | "month" | "custom") => {
    setPreset(next);
    if (next === "week") {
      const range = thisWeekRange();
      setFrom(range.from);
      setTo(range.to);
    }
    if (next === "month") {
      const range = thisMonthRange();
      setFrom(range.from);
      setTo(range.to);
    }
  };

  const reportQuery = useDepartmentReport({
    actorUserId,
    actorRole: view === "DI" ? "DI" : null,
    from,
    to,
    type,
  });
  const report = reportQuery.data;

  const exportPdf = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await downloadDepartmentReportPdf(report);
      toast.success("Report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export PDF");
    } finally {
      setExporting(false);
    }
  };

  if (!ready || view !== "DI") return null;

  return (
    <div className={embedded ? "" : "mx-auto max-w-7xl"}>
      {!embedded && (
        <PageHeader eyebrow="Digital Infrastructure" title="Department reports">
          <button
            type="button"
            disabled={!report || exporting}
            onClick={() => void exportPdf()}
            className="flex h-9 items-center gap-2 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="size-4" />
            {exporting ? "Preparing PDF…" : "Download PDF"}
          </button>
        </PageHeader>
      )}
      <p className="mb-5 flex items-start gap-2 font-sans text-sm text-slate-500 dark:text-slate-400">
        <BarChart3 className="mt-0.5 size-4 shrink-0 text-steel dark:text-primary" />
        Ticket and work-log activity for Digital Infrastructure. Filters apply to the on-screen report and the PDF.
      </p>

      <div className="mb-5 flex flex-wrap gap-2">
        {embedded && (
          <button
            type="button"
            disabled={!report || exporting}
            onClick={() => void exportPdf()}
            className="flex h-9 items-center gap-2 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="size-3.5" />
            {exporting ? "Preparing PDF…" : "Download PDF"}
          </button>
        )}
        {(["week", "month", "custom"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => applyPreset(option)}
            className={`h-9 rounded-lg border px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] ${
              preset === option
                ? "border-gold bg-navy text-navy-foreground"
                : "border-slate-200/80 bg-white/80 dark:border-border dark:bg-card"
            }`}
          >
            {option === "week" ? "This week" : option === "month" ? "This month" : "Custom"}
          </button>
        ))}
        <input
          type="date"
          value={from}
          onChange={(event) => {
            setPreset("custom");
            setFrom(event.target.value);
          }}
          className={field}
          aria-label="From date"
        />
        <input
          type="date"
          value={to}
          onChange={(event) => {
            setPreset("custom");
            setTo(event.target.value);
          }}
          className={field}
          aria-label="To date"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value as ReportScope)}
          className={field}
          aria-label="Report type"
        >
          {REPORT_SCOPES.map((option) => (
            <option key={option} value={option}>
              {REPORT_SCOPE_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      {!actorUserId ? (
        <p className={`${card} text-sm text-slate-500`}>Sign-in identity is still loading.</p>
      ) : reportQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : reportQuery.isError ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load the department report.
        </p>
      ) : !report ? (
        <p className={`${card} text-sm text-slate-500`}>No report data for this range.</p>
      ) : (
        <div className="space-y-6">
          {report.ticketSummary && (
            <section>
              <h2 className="mb-3 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ticket summary
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { label: "Opened", value: report.ticketSummary.opened },
                  { label: "Resolved", value: report.ticketSummary.resolved },
                  { label: "Reopened", value: report.ticketSummary.reopened },
                  { label: "Closed", value: report.ticketSummary.closed },
                  {
                    label: "Avg resolution",
                    value: `${report.ticketSummary.avgResolutionHours.toFixed(1)}h`,
                  },
                ].map((item) => (
                  <div key={item.label} className={card}>
                    <p className="font-sans text-xs text-slate-500">{item.label}</p>
                    <p className="mt-2 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {type !== "WORK_LOGS" && (
            <section>
              <h2 className="mb-3 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Staff performance
              </h2>
              {report.staff.length === 0 ? (
                <p className={`${card} text-sm text-slate-500`}>No DI staff found.</p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 dark:border-border dark:bg-card/90">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-muted/60 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Staff</th>
                        <th className="px-4 py-3 font-medium">Solved</th>
                        <th className="px-4 py-3 font-medium">Avg hours</th>
                        <th className="px-4 py-3 font-medium">Reopen rate</th>
                        <th className="px-4 py-3 font-medium">Avg rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-border">
                      {report.staff.map((row) => (
                        <tr key={row.userId}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800 dark:text-slate-100">{row.fullName}</p>
                            <p className="text-xs text-slate-500">{row.employeeId ?? "—"}</p>
                          </td>
                          <td className="px-4 py-3">{row.ticketsSolved}</td>
                          <td className="px-4 py-3">{row.avgResolutionHours.toFixed(1)}</td>
                          <td className="px-4 py-3">{row.reopenRate.toFixed(1)}%</td>
                          <td className="px-4 py-3">{row.avgRating == null ? "—" : row.avgRating.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {report.workLogSummary && (
            <section>
              <h2 className="mb-3 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Work log summary
              </h2>
              <div className="mb-3 grid gap-3 sm:grid-cols-2">
                <div className={card}>
                  <p className="font-sans text-xs text-slate-500">Total logs</p>
                  <p className="mt-2 font-sans text-2xl font-bold tracking-tight">{report.workLogSummary.totalLogs}</p>
                </div>
                <div className={card}>
                  <p className="font-sans text-xs text-slate-500">Hours logged</p>
                  <p className="mt-2 font-sans text-2xl font-bold tracking-tight">
                    {report.workLogSummary.totalHours.toFixed(1)}
                  </p>
                </div>
              </div>
              {report.workLogSummary.byType.length === 0 ? (
                <p className={`${card} text-sm text-slate-500`}>No work logs in this range.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {report.workLogSummary.byType.map((row) => (
                    <div key={row.workType} className={`${card} min-w-[10rem] flex-1`}>
                      <StatusPill status={WORK_LOG_TYPE_LABELS[row.workType]} />
                      <p className="mt-2 text-sm font-medium">
                        {row.count} logs · {formatMinutesSpent(row.minutes)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {type === "BOTH" && (
            <section>
              <h2 className="mb-3 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Combined activity
              </h2>
              {report.activity.length === 0 ? (
                <p className={`${card} text-sm text-slate-500`}>No activity in this range.</p>
              ) : (
                <div className="space-y-2">
                  {report.activity.map((item) => (
                    <div key={item.id} className={`${card} flex flex-wrap items-start justify-between gap-3`}>
                      <div>
                        <p className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">{item.detail}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill
                          status={
                            item.kind === "WORK_LOG"
                              ? "Work log"
                              : item.kind === "TICKET_CLOSED"
                                ? "Closed"
                                : "Open"
                          }
                        />
                        <span className="text-xs text-slate-500">{formatLogDate(item.at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
