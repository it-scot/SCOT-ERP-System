"use client";

import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Eye,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnnualLeaveReadOnlyCalendar } from "@/components/erp/leave/AnnualLeaveReadOnlyCalendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTeamAnnualLeaveSubmissions } from "@/hooks/use-annual-leave-submission";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  formatShortIsoDate,
  groupDateRanges,
  type AnnualLeaveSubmissionStatus,
  type TeamAnnualLeaveItem,
} from "@/lib/annual-leave-submission";
import { cn } from "@/lib/utils";

const HR_STATUS_LABELS: Record<AnnualLeaveSubmissionStatus, string> = {
  PENDING: "Pending HR Review",
  APPROVED: "HR Approved",
  REJECTED: "HR Rejected",
};

export function HodAnnualLeavePanel({ actorUserId }: { actorUserId: string }) {
  const searchParams = useSearchParams();
  const currentYear = new Date().getFullYear();
  const urlYear = Number(searchParams.get("year") || 0);
  const initialYear =
    Number.isFinite(urlYear) && urlYear >= 2024 && urlYear <= 2100
      ? urlYear
      : new Date().getMonth() === 11
        ? currentYear + 1
        : currentYear;
  const [targetYear, setTargetYear] = useState(initialYear);

  useEffect(() => {
    if (Number.isFinite(urlYear) && urlYear >= 2024 && urlYear <= 2100) {
      setTargetYear(urlYear);
    }
  }, [urlYear]);
  const [filter, setFilter] = useState<
    "ALL" | AnnualLeaveSubmissionStatus | "CHANGED"
  >("ALL");
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<TeamAnnualLeaveItem | null>(null);

  const listQuery = useTeamAnnualLeaveSubmissions(actorUserId, targetYear);
  const allItems = useMemo(
    () => listQuery.data?.items ?? [],
    [listQuery.data?.items],
  );
  const windowInfo = listQuery.data?.window ?? null;

  const stats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let changed = 0;
    for (const row of allItems) {
      if (row.status === "APPROVED") approved += 1;
      else if (row.status === "PENDING") pending += 1;
      if (
        (row.changeCount ?? 0) > 0 ||
        row.pendingChange?.status === "PENDING"
      ) {
        changed += 1;
      }
    }
    return { total: allItems.length, approved, pending, changed };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((row) => {
      if (filter === "CHANGED") {
        if (
          (row.changeCount ?? 0) === 0 &&
          row.pendingChange?.status !== "PENDING"
        ) {
          return false;
        }
      } else if (filter !== "ALL" && row.status !== filter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.user?.name ?? "",
        row.user?.employeeId ?? "",
        row.user?.department?.name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allItems, filter, search]);

  const yearOptions = [
    currentYear - 1,
    currentYear,
    currentYear + 1,
    currentYear + 2,
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:flex-row sm:items-center sm:justify-between dark:border-border dark:bg-card/90">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="size-4 text-[#224c94] dark:text-[#f4b700]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-foreground">
              Team Submitted Annual Leave Plans ({targetYear})
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-muted-foreground">
            View your team&apos;s submitted annual leave plans, HR approval status, and any 1-time quarter reschedule updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-muted-foreground">
            Year
          </label>
          <select
            value={targetYear}
            onChange={(e) => setTargetYear(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#224c94] focus:outline-none dark:border-border dark:bg-background dark:text-foreground"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="Team Submissions"
          value={stats.total}
          icon={CalendarDays}
          active={filter === "ALL"}
          onClick={() => setFilter("ALL")}
        />
        <SummaryCard
          label="HR Approved"
          value={stats.approved}
          icon={CheckCircle2}
          tone="emerald"
          active={filter === "APPROVED"}
          onClick={() => setFilter("APPROVED")}
        />
        <SummaryCard
          label="Pending HR Review"
          value={stats.pending}
          icon={Clock3}
          tone="amber"
          active={filter === "PENDING"}
          onClick={() => setFilter("PENDING")}
        />
        <SummaryCard
          label="Changed / Pending Change"
          value={stats.changed}
          icon={RefreshCw}
          tone="sky"
          active={filter === "CHANGED"}
          onClick={() => setFilter("CHANGED")}
        />
      </div>

      {/* Search & filter bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee name, Staff ID, or department…"
            className="h-9 pl-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "ALL", label: "All" },
              { value: "APPROVED", label: "HR Approved" },
              { value: "PENDING", label: "Pending HR" },
              { value: "REJECTED", label: "Rejected" },
              { value: "CHANGED", label: "Changes" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.value}
              type="button"
              onClick={() => setFilter(pill.value)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                filter === pill.value
                  ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-300 dark:hover:bg-muted",
              )}
            >
              {pill.label}
            </button>
          ))}
          {(search.trim() || filter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setFilter("ALL");
              }}
              className="btn-outline inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs cursor-pointer"
            >
              <X className="size-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        {listQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-muted-foreground">
            Loading team annual leave plans for {targetYear}…
          </div>
        ) : listQuery.isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
            Could not load team annual leave plans.
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-muted-foreground">
            No submitted annual leave plans for your team in {targetYear}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-border dark:bg-muted/40 dark:text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Planned Quarters &amp; Dates</th>
                  <th className="px-4 py-3">Days / Entitled</th>
                  <th className="px-4 py-3">HR Status</th>
                  <th className="px-4 py-3">1-Time Change Updates</th>
                  <th className="px-4 py-3 text-right">Calendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-border">
                {filteredItems.map((row) => {
                  const quarters = row.quarters ?? [];
                  const ranges = groupDateRanges(row.dates);
                  const change = row.pendingChange;
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-foreground">
                          {row.user?.name ?? "Unknown"}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-muted-foreground">
                          {row.user?.employeeId ?? "—"}
                          {row.user?.department?.name
                            ? ` · ${row.user.department.name}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {quarters.length > 0
                            ? quarters.map((q) => (
                                <span
                                  key={q.quarterIndex}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 dark:border-border dark:bg-muted/50 dark:text-slate-200"
                                >
                                  <strong className="text-[#071b3c] dark:text-[#f4b700]">
                                    Q{q.quarterIndex}
                                  </strong>
                                  <span>
                                    {q.startDate === q.endDate
                                      ? formatShortIsoDate(q.startDate)
                                      : `${formatShortIsoDate(q.startDate)} – ${formatShortIsoDate(q.endDate)}`}
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-muted-foreground">
                                    ({q.workingDays}d)
                                  </span>
                                </span>
                              ))
                            : ranges.slice(0, 3).map((r) => (
                                <span
                                  key={`${r.start}-${r.end}`}
                                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 dark:border-border dark:bg-muted/50 dark:text-slate-200"
                                >
                                  {r.start === r.end
                                    ? formatShortIsoDate(r.start)
                                    : `${formatShortIsoDate(r.start)} – ${formatShortIsoDate(r.end)}`}
                                </span>
                              ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-foreground">
                        <div>
                          {row.totalDays} / {row.entitledDays}
                        </div>
                        {row.entitlementBasis?.summary && (
                          <p className="mt-0.5 text-[10px] font-normal text-slate-500 dark:text-muted-foreground">
                            {row.entitlementBasis.summary}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[row.status]}`}
                        >
                          {HR_STATUS_LABELS[row.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {change?.status === "PENDING" ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                              <RefreshCw className="size-3" />
                              Q{change.quarterIndex} Change Pending HR
                            </span>
                            <p className="text-[10px] text-slate-500 dark:text-muted-foreground">
                              Requested:{" "}
                              {change.newDates.length > 0
                                ? `${formatShortIsoDate(change.newDates[0])}${change.newDates.length > 1 ? ` – ${formatShortIsoDate(change.newDates[change.newDates.length - 1])}` : ""}`
                                : "—"}
                            </p>
                          </div>
                        ) : change?.status === "APPROVED" ||
                          (row.changeCount ?? 0) >= 1 ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200">
                              <CheckCircle2 className="size-3" />
                              Updated (HR Approved)
                            </span>
                            {change?.oldDates?.length ? (
                              <p className="text-[10px] text-slate-500 dark:text-muted-foreground">
                                Q{change.quarterIndex} moved from{" "}
                                <span className="line-through">
                                  {formatShortIsoDate(change.oldDates[0])}
                                </span>
                              </p>
                            ) : null}
                          </div>
                        ) : change?.status === "REJECTED" ? (
                          <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                            Change Rejected · Original Kept
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Original plan
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setViewing(row)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-border dark:text-slate-200 dark:hover:bg-muted cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View detail modal */}
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(null)}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0">
          {viewing && (
            <>
              <DialogHeader className="border-b border-slate-200/80 px-5 py-4 dark:border-border">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-foreground">
                      {viewing.user?.name} — {viewing.targetYear} Annual Leave Plan
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                      {viewing.totalDays} of {viewing.entitledDays} entitled days
                      {viewing.user?.department?.name
                        ? ` · ${viewing.user.department.name}`
                        : ""}
                    </DialogDescription>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[viewing.status]}`}
                  >
                    {HR_STATUS_LABELS[viewing.status]}
                  </span>
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {viewing.pendingChange &&
                  (viewing.pendingChange.status === "PENDING" ||
                    viewing.pendingChange.status === "APPROVED") && (
                    <div
                      className={cn(
                        "rounded-2xl border p-3.5 space-y-2.5",
                        viewing.pendingChange.status === "APPROVED"
                          ? "border-teal-300 bg-teal-50/80 dark:border-teal-700 dark:bg-teal-950/35"
                          : "border-amber-300 bg-amber-50/80 dark:border-amber-700 dark:bg-amber-950/35",
                      )}
                    >
                      <p
                        className={cn(
                          "text-xs font-bold uppercase tracking-wide",
                          viewing.pendingChange.status === "APPROVED"
                            ? "text-teal-900 dark:text-teal-200"
                            : "text-amber-900 dark:text-amber-200",
                        )}
                      >
                        {viewing.pendingChange.status === "APPROVED"
                          ? `Quarter ${viewing.pendingChange.quarterIndex} Updated via HR-Approved 1-Time Change`
                          : `Quarter ${viewing.pendingChange.quarterIndex} 1-Time Change Pending HR Approval`}
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="rounded-xl border border-rose-200 bg-white/80 p-2.5 dark:border-rose-800 dark:bg-slate-900/60">
                          <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                            Previous Dates
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {viewing.pendingChange.oldDates.map((d) => (
                              <span
                                key={d}
                                className="rounded-md bg-rose-100 px-2 py-0.5 text-xs text-rose-800 line-through dark:bg-rose-950/60 dark:text-rose-200"
                              >
                                {formatShortIsoDate(d)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-white/80 p-2.5 dark:border-emerald-800 dark:bg-slate-900/60">
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {viewing.pendingChange.status === "APPROVED"
                              ? "New Active Dates"
                              : "Requested New Dates"}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {viewing.pendingChange.newDates.map((d) => (
                              <span
                                key={d}
                                className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100"
                              >
                                {formatShortIsoDate(d)}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      {viewing.pendingChange.note && (
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          <strong>Employee reason:</strong>{" "}
                          {viewing.pendingChange.note}
                        </p>
                      )}
                    </div>
                  )}

                <AnnualLeaveReadOnlyCalendar
                  targetYear={viewing.targetYear}
                  selectedDates={viewing.dates}
                  holidays={listQuery.data?.holidays}
                  holidayNames={listQuery.data?.holidayNames}
                  holidayKinds={listQuery.data?.holidayKinds}
                  blockedMonths={windowInfo?.blockedMonths ?? []}
                  blockedDates={windowInfo?.blockedDates ?? []}
                  staffType={viewing.user?.staffType}
                  schedules={viewing.user?.workSchedules}
                />

                {(viewing.quarters?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-muted-foreground">
                      Planned Quarters ({viewing.quarters!.length})
                    </p>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-border dark:border-border">
                      {viewing.quarters!.map((q) => (
                        <div
                          key={q.quarterIndex}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-foreground">
                              {q.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-muted-foreground">
                              {q.startDate === q.endDate
                                ? formatShortIsoDate(q.startDate)
                                : `${formatShortIsoDate(q.startDate)} – ${formatShortIsoDate(q.endDate)}`}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {q.workingDays} working day
                            {q.workingDays === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone = "navy",
  active,
  onClick,
}: {
  label: string;
  value: number;
  icon: typeof CalendarDays;
  tone?: "navy" | "amber" | "emerald" | "sky";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "amber"
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        : tone === "sky"
          ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
          : "bg-navy/8 text-navy dark:bg-gold/15 dark:text-gold";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-white/90 p-3.5 text-left shadow-sm transition-all hover:shadow-md dark:bg-card/90",
        active
          ? "border-navy ring-1 ring-navy/25 dark:border-gold dark:ring-gold/30"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-sans text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
      </div>
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          iconTone,
        )}
      >
        <Icon className="size-5" />
      </span>
    </button>
  );
}
