"use client";

import {
  Ban,
  BellRing,
  CalendarDays,
  Check,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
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
  useApproveAnnualLeaveQuarterChange,
  useApproveAnnualLeaveSubmission,
  useHrAnnualLeaveSubmissions,
  useOpenAnnualLeaveWindow,
  useRejectAnnualLeaveQuarterChange,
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

const MONTH_CHIPS = [
  { num: 1, short: "Jan" },
  { num: 2, short: "Feb" },
  { num: 3, short: "Mar" },
  { num: 4, short: "Apr" },
  { num: 5, short: "May" },
  { num: 6, short: "Jun" },
  { num: 7, short: "Jul" },
  { num: 8, short: "Aug" },
  { num: 9, short: "Sep" },
  { num: 10, short: "Oct" },
  { num: 11, short: "Nov" },
  { num: 12, short: "Dec" },
] as const;

type Props = {
  actorUserId: string;
};

export function HrAnnualLeavePanel({ actorUserId }: Props) {
  const searchParams = useSearchParams();
  const defaultYear = new Date().getFullYear() + 1;
  const urlYear = Number(searchParams.get("year") || 0);
  const [targetYear, setTargetYear] = useState(
    Number.isFinite(urlYear) && urlYear >= 2024 && urlYear <= 2100
      ? urlYear
      : defaultYear,
  );
  const [statusFilter, setStatusFilter] = useState<
    AnnualLeaveSubmissionStatus | "" | "CHANGE_PENDING"
  >("");
  const [deadline, setDeadline] = useState(`${defaultYear - 1}-12-14`);
  const [blockedMonths, setBlockedMonths] = useState<number[]>([]);
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [blockedDateInput, setBlockedDateInput] = useState("");
  const [viewing, setViewing] = useState<AnnualLeaveSubmissionItem | null>(null);
  const [rejecting, setRejecting] = useState<{
    item: AnnualLeaveSubmissionItem;
    mode: "submission" | "change";
  } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    if (Number.isFinite(urlYear) && urlYear >= 2024 && urlYear <= 2100) {
      setTargetYear(urlYear);
    }
  }, [urlYear]);

  // Fetch all submissions for targetYear and filter client-side so tab pill counts stay accurate
  const listQuery = useHrAnnualLeaveSubmissions(actorUserId, targetYear);
  const openWindowMutation = useOpenAnnualLeaveWindow();
  const approveMutation = useApproveAnnualLeaveSubmission();
  const rejectMutation = useRejectAnnualLeaveSubmission();
  const approveChangeMutation = useApproveAnnualLeaveQuarterChange();
  const rejectChangeMutation = useRejectAnnualLeaveQuarterChange();

  const windowInfo = listQuery.data?.window ?? null;
  const allItems = useMemo(() => listQuery.data?.items ?? [], [listQuery.data?.items]);
  const items = useMemo(() => {
    if (!statusFilter) return allItems;
    if (statusFilter === "CHANGE_PENDING") {
      return allItems.filter((r) => r.pendingChange?.status === "PENDING");
    }
    return allItems.filter((r) => r.status === statusFilter);
  }, [allItems, statusFilter]);

  useEffect(() => {
    if (listQuery.data?.window?.deadline) {
      setDeadline(listQuery.data.window.deadline);
    } else if (listQuery.data?.defaultDeadline) {
      setDeadline(listQuery.data.defaultDeadline);
    } else {
      setDeadline(`${targetYear - 1}-12-14`);
    }
    setBlockedMonths(listQuery.data?.window?.blockedMonths ?? []);
    setBlockedDates(listQuery.data?.window?.blockedDates ?? []);
    setBlockedDateInput("");
  }, [
    listQuery.data?.window?.deadline,
    listQuery.data?.window?.blockedMonths,
    listQuery.data?.window?.blockedDates,
    listQuery.data?.defaultDeadline,
    targetYear,
  ]);

  const counts = useMemo(() => {
    return {
      total: allItems.length,
      pending: allItems.filter((r) => r.status === "PENDING").length,
      approved: allItems.filter((r) => r.status === "APPROVED").length,
      rejected: allItems.filter((r) => r.status === "REJECTED").length,
      changePending: allItems.filter(
        (r) => r.pendingChange?.status === "PENDING",
      ).length,
    };
  }, [allItems]);

  const toggleBlockedMonth = (monthNum: number) => {
    setBlockedMonths((prev) =>
      prev.includes(monthNum)
        ? prev.filter((m) => m !== monthNum)
        : [...prev, monthNum].sort((a, b) => a - b),
    );
  };

  const addBlockedDate = () => {
    if (!blockedDateInput) return;
    if (!blockedDateInput.startsWith(`${targetYear}-`)) return;
    setBlockedDates((prev) =>
      prev.includes(blockedDateInput)
        ? prev
        : [...prev, blockedDateInput].sort(),
    );
    setBlockedDateInput("");
  };

  const removeBlockedDate = (iso: string) => {
    setBlockedDates((prev) => prev.filter((d) => d !== iso));
  };

  const handleSaveWindow = async (isOpen: boolean) => {
    if (!deadline) {
      toast.error("Please choose a submission deadline date first");
      return;
    }
    try {
      await openWindowMutation.mutateAsync({
        actorUserId,
        actorRole: "HR",
        targetYear,
        deadline,
        isOpen,
        blockedMonths,
        blockedDates,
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

  const handleApproveChange = async (item: AnnualLeaveSubmissionItem) => {
    try {
      await approveChangeMutation.mutateAsync({ id: item.id, actorUserId });
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejecting || rejectReason.trim().length < 3) return;
    try {
      if (rejecting.mode === "change") {
        await rejectChangeMutation.mutateAsync({
          id: rejecting.item.id,
          actorUserId,
          rejectionReason: rejectReason.trim(),
        });
      } else {
        await rejectMutation.mutateAsync({
          id: rejecting.item.id,
          actorUserId,
          rejectionReason: rejectReason.trim(),
        });
      }
      setRejecting(null);
      setRejectReason("");
    } catch {
      // Handled via mutation onError Sonner toast
    }
  };

  const yearOptions = [defaultYear - 1, defaultYear, defaultYear + 1, defaultYear + 2];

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
                {windowInfo?.isOpen ? "Publish / Update Panel" : "Open & Publish to All Staff"}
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

        {/* Non-leave periods configuration (months & specific dates) */}
        <div className="mt-4 space-y-3 border-t border-slate-200/80 pt-4 dark:border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ban className="size-4 text-rose-600 dark:text-rose-400" />
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Non-Leave Periods ({targetYear}) — Disabled in Employee Calendar
              </p>
            </div>
            {(blockedMonths.length > 0 || blockedDates.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setBlockedMonths([]);
                  setBlockedDates([]);
                }}
                className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
              >
                Clear non-leave periods
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-muted-foreground">
              Block full months (click to toggle):
            </p>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
              {MONTH_CHIPS.map((m) => {
                const blocked = blockedMonths.includes(m.num);
                return (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => toggleBlockedMonth(m.num)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      blocked
                        ? "border-rose-500 bg-rose-600 text-white shadow-xs hover:bg-rose-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-background dark:text-slate-200 dark:hover:bg-muted"
                    }`}
                  >
                    {m.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-muted-foreground">
                Block specific date in {targetYear}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  min={`${targetYear}-01-01`}
                  max={`${targetYear}-12-31`}
                  value={blockedDateInput}
                  onChange={(e) => setBlockedDateInput(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-[#224c94] focus:outline-none dark:border-border dark:bg-background dark:text-foreground"
                />
                <button
                  type="button"
                  disabled={!blockedDateInput || !blockedDateInput.startsWith(`${targetYear}-`)}
                  onClick={addBlockedDate}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Add date
                </button>
              </div>
            </div>

            {blockedDates.length > 0 && (
              <div className="flex flex-1 flex-wrap gap-1.5">
                {blockedDates.map((iso) => (
                  <span
                    key={iso}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {formatShortIsoDate(iso)}
                    <button
                      type="button"
                      onClick={() => removeBlockedDate(iso)}
                      className="text-rose-500 hover:text-rose-800 cursor-pointer"
                      aria-label={`Remove blocked date ${iso}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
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
              {
                value: "CHANGE_PENDING",
                label: `Change Requests (${counts.changePending})`,
              },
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
                    : tab.value === "CHANGE_PENDING" && counts.changePending > 0
                      ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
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
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ANNUAL_SUBMISSION_STATUS_BADGE[row.status]}`}
                          >
                            {ANNUAL_SUBMISSION_STATUS_LABELS[row.status]}
                          </span>
                          {row.pendingChange?.status === "PENDING" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                              <RefreshCw className="size-2.5" />
                              Q{row.pendingChange.quarterIndex} change pending
                            </span>
                          )}
                          {(row.changeCount ?? 0) >= 1 &&
                            row.pendingChange?.status !== "PENDING" && (
                              <span className="text-[10px] text-slate-500 dark:text-muted-foreground">
                                1/1 change used
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                                  setRejecting({ item: row, mode: "submission" });
                                  setRejectReason("");
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
                              >
                                <X className="size-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                          {row.pendingChange?.status === "PENDING" && (
                            <>
                              <WriteButton
                                type="button"
                                pending={
                                  approveChangeMutation.isPending &&
                                  approveChangeMutation.variables?.id === row.id
                                }
                                onClick={() => handleApproveChange(row)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-teal-600 px-2.5 text-xs font-medium text-white hover:bg-teal-700"
                              >
                                <Check className="size-3.5" />
                                Approve Change
                              </WriteButton>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejecting({ item: row, mode: "change" });
                                  setRejectReason("");
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
                              >
                                <X className="size-3.5" />
                                Reject Change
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
                {viewing.pendingChange?.status === "PENDING" && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3 dark:border-amber-700 dark:bg-amber-950/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                        Pending 1-Time Quarter {viewing.pendingChange.quarterIndex} Change Request
                      </p>
                      <div className="flex items-center gap-1.5">
                        <WriteButton
                          type="button"
                          pending={approveChangeMutation.isPending}
                          onClick={async () => {
                            await handleApproveChange(viewing);
                            setViewing(null);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <Check className="size-3.5" />
                          Approve Change
                        </WriteButton>
                        <button
                          type="button"
                          onClick={() => {
                            const current = viewing;
                            setViewing(null);
                            setRejecting({ item: current, mode: "change" });
                            setRejectReason("");
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                        >
                          <X className="size-3.5" />
                          Reject Change
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-rose-200 bg-white/80 p-3 dark:border-rose-800 dark:bg-slate-900/60">
                        <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          Old Quarter Dates (will be removed)
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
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
                      <div className="rounded-xl border border-emerald-200 bg-white/80 p-3 dark:border-emerald-800 dark:bg-slate-900/60">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          New Requested Dates
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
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
                      <p className="text-xs text-amber-900 dark:text-amber-200">
                        <strong>Reason for change:</strong> {viewing.pendingChange.note}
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
            <DialogTitle>
              {rejecting?.mode === "change"
                ? `Reject Quarter ${rejecting.item.pendingChange?.quarterIndex ?? ""} Change Request`
                : "Reject Annual Leave Submission"}
            </DialogTitle>
            <DialogDescription>
              {rejecting?.mode === "change"
                ? `Provide a reason for ${rejecting.item.user?.name}. Their original approved dates will remain active.`
                : `Provide a reason for ${rejecting?.item.user?.name}. They will be notified and can revise and resubmit.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={500}
              placeholder="e.g., Overlaps with departmental exam week; please shift dates."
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
                pending={
                  rejectMutation.isPending || rejectChangeMutation.isPending
                }
                disabled={rejectReason.trim().length < 3}
                onClick={handleRejectSubmit}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {rejecting?.mode === "change"
                  ? "Reject Change & Notify"
                  : "Reject & Notify Employee"}
              </WriteButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
