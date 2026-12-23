"use client";

import {
  BellRing,
  CalendarDays,
  Check,
  Eye,
  Lock,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import { AnnualLeaveReadOnlyCalendar } from "@/components/erp/leave/AnnualLeaveReadOnlyCalendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useApproveAnnualLeaveSubmission,
  useHrAnnualLeaveSubmissions,
  useOpenAnnualLeaveWindow,
  useRejectAnnualLeaveSubmission,
} from "@/hooks/use-annual-leave-submission";
import {
  ANNUAL_SUBMISSION_STATUS_BADGE,
  ANNUAL_SUBMISSION_STATUS_LABELS,
  formatShortIsoDate,
  groupDateRanges,
  type AnnualLeaveSubmissionItem,
  type AnnualLeaveSubmissionStatus,
} from "@/lib/annual-leave-submission";

type Props = {
  actorUserId: string;
};

export function HrAnnualLeavePanel({ actorUserId }: Props) {
  const defaultYear = new Date().getFullYear() + 1;
  const [targetYear, setTargetYear] = useState(defaultYear);
  const [statusFilter, setStatusFilter] = useState<AnnualLeaveSubmissionStatus | "">("");
  const [deadline, setDeadline] = useState(`${defaultYear - 1}-12-14`);
  const [viewing, setViewing] = useState<AnnualLeaveSubmissionItem | null>(null);
  const [rejecting, setRejecting] = useState<AnnualLeaveSubmissionItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const listQuery = useHrAnnualLeaveSubmissions(
    actorUserId,
    targetYear,
    statusFilter || undefined,
  );
  const openWindowMutation = useOpenAnnualLeaveWindow();
  const approveMutation = useApproveAnnualLeaveSubmission();
  const rejectMutation = useRejectAnnualLeaveSubmission();

  const windowInfo = listQuery.data?.window ?? null;
  const items = listQuery.data?.items ?? [];

  useEffect(() => {
    if (listQuery.data?.window?.deadline) {
      setDeadline(listQuery.data.window.deadline);
    } else if (listQuery.data?.defaultDeadline) {
      setDeadline(listQuery.data.defaultDeadline);
    } else {
      setDeadline(`${targetYear - 1}-12-14`);
    }
  }, [listQuery.data?.window?.deadline, listQuery.data?.defaultDeadline, targetYear]);

  const counts = useMemo(() => {
    const all = items;
    return {
      total: all.length,
      pending: all.filter((r) => r.status === "PENDING").length,
      approved: all.filter((r) => r.status === "APPROVED").length,
      rejected: all.filter((r) => r.status === "REJECTED").length,
    };
  }, [items]);

  const handleSaveWindow = async (isOpen: boolean) => {
    if (!deadline) return;
    try {
      await openWindowMutation.mutateAsync({
        actorUserId,
        actorRole: "HR",
        targetYear,
        deadline,
        isOpen,
      });
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const handleApprove = async (item: AnnualLeaveSubmissionItem) => {
    try {
      await approveMutation.mutateAsync({ id: item.id, actorUserId });
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejecting || rejectReason.trim().length < 3) return;
    try {
      await rejectMutation.mutateAsync({
        id: rejecting.id,
        actorUserId,
        rejectionReason: rejectReason.trim(),
      });
      setRejecting(null);
      setRejectReason("");
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const yearOptions = [defaultYear - 1, defaultYear, defaultYear + 1];

  return (
    <div className="space-y-5">
      {/* Window configuration card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarDays className="size-5 text-[#224c94] dark:text-[#f4b700]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-foreground">
                Annual Leave Submission Window
              </h2>
              {windowInfo?.isOpen ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Open
                </span>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-border dark:bg-muted dark:text-muted-foreground">
                  {windowInfo ? "Closed" : "Not opened"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-muted-foreground">
              Open submission for next year&apos;s annual leave (default deadline: end of 2nd week of December). Opening notifies all active employees in-app.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-muted-foreground">
                Target year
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

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-muted-foreground">
                Submission deadline
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#224c94] focus:outline-none dark:border-border dark:bg-background dark:text-foreground"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <WriteButton
                type="button"
                pending={openWindowMutation.isPending}
                onClick={() => handleSaveWindow(true)}
                className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs sm:text-sm font-medium shadow-sm"
              >
                <BellRing className="size-4" />
                {windowInfo?.isOpen ? "Update deadline" : "Open & Notify All Staff"}
              </WriteButton>

              {windowInfo?.isOpen && (
                <WriteButton
                  type="button"
                  pending={openWindowMutation.isPending}
                  onClick={() => handleSaveWindow(false)}
                  className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs sm:text-sm font-medium"
                >
                  <Lock className="size-3.5" />
                  Close window
                </WriteButton>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filter pills & counts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "", label: `All (${counts.total})` },
              { value: "PENDING", label: `Pending (${counts.pending})` },
              { value: "APPROVED", label: `Approved (${counts.approved})` },
              { value: "REJECTED", label: `Rejected (${counts.rejected})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value || "ALL"}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-300 dark:hover:bg-muted"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Submissions table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        {listQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-muted-foreground">
            Loading {targetYear} annual leave submissions...
          </div>
        ) : listQuery.isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
            Could not load annual leave submissions.
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-muted-foreground">
            No annual leave submissions for {targetYear} yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-border dark:bg-muted/40 dark:text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Planned Dates</th>
                  <th className="px-4 py-3">Days / Entitled</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-border">
                {items.map((row) => {
                  const ranges = groupDateRanges(row.dates);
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
                          {row.user?.employeeId}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {row.user?.department?.name ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {ranges.slice(0, 2).map((r) => (
                            <span
                              key={`${r.start}-${r.end}`}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 dark:border-border dark:bg-muted/50 dark:text-slate-200"
                            >
                              {r.start === r.end
                                ? formatShortIsoDate(r.start)
                                : `${formatShortIsoDate(r.start)} – ${formatShortIsoDate(r.end)}`}
                            </span>
                          ))}
                          {ranges.length > 2 && (
                            <span className="text-xs text-slate-500 dark:text-muted-foreground">
                              +{ranges.length - 2} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-foreground">
                        {row.totalDays} / {row.entitledDays}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[row.status]}`}
                        >
                          {ANNUAL_SUBMISSION_STATUS_LABELS[row.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewing(row)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-border dark:text-slate-200 dark:hover:bg-muted cursor-pointer"
                          >
                            <Eye className="size-3.5" />
                            View
                          </button>
                          {row.status === "PENDING" && (
                            <>
                              <WriteButton
                                type="button"
                                pending={
                                  approveMutation.isPending &&
                                  approveMutation.variables?.id === row.id
                                }
                                onClick={() => handleApprove(row)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700"
                              >
                                <Check className="size-3.5" />
                                Approve
                              </WriteButton>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejecting(row);
                                  setRejectReason("");
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
                              >
                                <X className="size-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View submission detail dialog */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0">
          {viewing && (
            <>
              <DialogHeader className="border-b border-slate-200/80 px-5 py-4 dark:border-border">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-foreground">
                      {viewing.user?.name} — {viewing.targetYear} Annual Leave
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                      {viewing.totalDays} of {viewing.entitledDays} entitled days selected
                      {viewing.user?.department?.name
                        ? ` · ${viewing.user.department.name}`
                        : ""}
                    </DialogDescription>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[viewing.status]}`}
                  >
                    {ANNUAL_SUBMISSION_STATUS_LABELS[viewing.status]}
                  </span>
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                <AnnualLeaveReadOnlyCalendar
                  targetYear={viewing.targetYear}
                  selectedDates={viewing.dates}
                  holidays={listQuery.data?.holidays}
                  holidayNames={listQuery.data?.holidayNames}
                  holidayKinds={listQuery.data?.holidayKinds}
                  staffType={viewing.user?.staffType}
                  schedules={viewing.user?.workSchedules}
                />

                {/* Existing date range summary */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-muted-foreground">
                    Selected Date Ranges ({groupDateRanges(viewing.dates).length})
                  </p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-border dark:border-border">
                    {groupDateRanges(viewing.dates).map((r) => (
                      <div
                        key={`${r.start}-${r.end}`}
                        className="flex items-center justify-between px-3.5 py-2 text-sm"
                      >
                        <span className="font-medium text-slate-800 dark:text-foreground">
                          {r.start === r.end
                            ? formatShortIsoDate(r.start)
                            : `${formatShortIsoDate(r.start)} – ${formatShortIsoDate(r.end)}`}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-muted-foreground">
                          {r.count} day{r.count === 1 ? "" : "s"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {viewing.note && (
                  <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-muted/50 dark:text-slate-300">
                    <strong>Employee note:</strong> {viewing.note}
                  </p>
                )}
                {viewing.rejectionReason && (
                  <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                    <strong>Rejection reason:</strong> {viewing.rejectionReason}
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject reason dialog */}
      <Dialog open={Boolean(rejecting)} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Annual Leave Submission</DialogTitle>
            <DialogDescription>
              Provide a reason for {rejecting?.user?.name}. They will be notified and can revise and resubmit.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={500}
              placeholder="e.g., Overlaps with departmental exam week; please shift April dates."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#224c94] focus:outline-none dark:border-border dark:bg-background dark:text-foreground"
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className="btn-outline h-9 rounded-lg px-4 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={rejectMutation.isPending}
                disabled={rejectReason.trim().length < 3}
                onClick={handleRejectSubmit}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Reject &amp; Notify Employee
              </WriteButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
