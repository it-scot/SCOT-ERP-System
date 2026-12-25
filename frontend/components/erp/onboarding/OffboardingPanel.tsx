"use client";

import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Handshake,
  Hash,
  Laptop,
  Lock,
  LogOut,
  Package,
  Printer,
  Search,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ResignationProgress } from "@/components/erp/requests/ResignationProgress";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useSettings } from "@/hooks/use-settings";
import {
  useConfirmHandover,
  useHandoverAssets,
  useResignations,
  useWorkHandover,
} from "@/hooks/use-staff-requests";
import { downloadAssetDocumentPdf } from "@/lib/asset-document-pdf";
import { ASSET_CONDITION_LABELS, type AssetCondition } from "@/lib/assets";
import {
  RESIGNATION_STATUS_LABELS,
  type HandoverConfirmItemPayload,
  type HandoverStageStatus,
  type ResignationRecord,
  type ResignationStatus,
} from "@/lib/staff-requests";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type OffboardingFilter = "ALL" | "ACTION_NEEDED" | ResignationStatus;
type HandoverOutcome = "PENDING" | "RETURNED" | "DAMAGED" | "EXCEPTION";

type HandoverItemUiState = {
  outcome: HandoverOutcome;
  condition: AssetCondition;
  notes: string;
};

function stageDot(status: HandoverStageStatus) {
  if (status === "COMPLETED") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900";
  }
  if (status === "INITIATED") {
    return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900";
  }
  return "bg-slate-50 text-slate-500 border-slate-200 dark:bg-muted dark:text-slate-400 dark:border-border";
}

export function OffboardingPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const role = actor.user?.role ?? null;
  const query = useResignations(userId, role);
  const settingsQuery = useSettings();
  const work = useWorkHandover();
  const handover = useConfirmHandover();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OffboardingFilter>("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const urlResignationId =
    searchParams.get("section") === "offboarding"
      ? searchParams.get("id")
      : null;
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const selectedId = localSelectedId ?? urlResignationId;
  const setSelectedId = (next: string | null) => {
    setLocalSelectedId(next);
    if (!next && urlResignationId) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("id");
      const qs = params.toString();
      router.replace(qs ? `/recruitment?${qs}` : "/recruitment", {
        scroll: false,
      });
    }
  };
  useAutoReadNotifications(
    userId,
    selectedId ? { resignationRequestId: selectedId } : null,
  );
  const [busyWorkId, setBusyWorkId] = useState<string | null>(null);

  const [handoverTarget, setHandoverTarget] = useState<{
    row: ResignationRecord;
    kind: "admin" | "it";
    readOnly?: boolean;
  } | null>(null);
  const [assetState, setAssetState] = useState<
    Record<string, HandoverItemUiState>
  >({});

  const assetsQuery = useHandoverAssets(
    handoverTarget?.row.id ?? null,
    userId,
    handoverTarget?.kind ?? "admin",
    Boolean(handoverTarget),
  );

  const isSupervisorView = view === "HOD" || view === "COO";

  const rows = useMemo(
    () =>
      (query.data ?? []).filter(
        (row) => row.status !== "WITHDRAWN" && row.userId !== userId,
      ),
    [query.data, userId],
  );

  const actionInfoFor = (row: ResignationRecord) => {
    const isHandoverPhase =
      row.status === "CONFIRMED" ||
      row.status === "COMPLETED" ||
      row.status === "RESIGNED";
    const canStartWork =
      isSupervisorView &&
      isHandoverPhase &&
      row.workHandoverStatus === "PENDING";
    const canCompleteWork =
      isSupervisorView &&
      isHandoverPhase &&
      row.workHandoverStatus === "INITIATED";
    const canConfirmAdmin =
      view === "ADMIN_LOGISTICS" &&
      isHandoverPhase &&
      row.adminHandoverStatus !== "COMPLETED";
    const canConfirmIt =
      view === "DI" &&
      isHandoverPhase &&
      row.adminHandoverStatus === "COMPLETED" &&
      row.itHandoverStatus !== "COMPLETED";
    const waitingAdminForIt =
      view === "DI" &&
      isHandoverPhase &&
      row.adminHandoverStatus !== "COMPLETED" &&
      row.itHandoverStatus !== "COMPLETED";
    const needsMyAction =
      canStartWork || canCompleteWork || canConfirmAdmin || canConfirmIt;
    return {
      canStartWork,
      canCompleteWork,
      canConfirmAdmin,
      canConfirmIt,
      waitingAdminForIt,
      needsMyAction,
    };
  };

  const departments = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) {
      if (row.user.department?.id && row.user.department.name) {
        map.set(row.user.department.id, row.user.department.name);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const stats = useMemo(() => {
    let urgent = 0;
    let inProgress = 0;
    let readyOrResigned = 0;
    for (const row of rows) {
      const info = actionInfoFor(row);
      if (info.needsMyAction) urgent += 1;
      if (row.status === "CONFIRMED" || row.status === "WITHDRAWAL_OPEN") {
        inProgress += 1;
      }
      if (row.status === "COMPLETED" || row.status === "RESIGNED") {
        readyOrResigned += 1;
      }
    }
    return { total: rows.length, urgent, inProgress, readyOrResigned };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, view]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (statusFilter === "ACTION_NEEDED") {
          if (!actionInfoFor(row).needsMyAction) return false;
        } else if (statusFilter !== "ALL" && row.status !== statusFilter) {
          return false;
        }
        if (deptFilter !== "ALL" && row.user.department?.id !== deptFilter) {
          return false;
        }
        if (!q) return true;
        const haystack = [
          formatStaffCardName(row.user),
          row.user.employeeId ?? "",
          row.user.department?.name ?? "",
          row.user.designation ?? "",
          RESIGNATION_STATUS_LABELS[row.status],
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const aUrgent = actionInfoFor(a).needsMyAction ? 1 : 0;
        const bUrgent = actionInfoFor(b).needsMyAction ? 1 : 0;
        if (aUrgent !== bUrgent) return bUrgent - aUrgent;
        return a.lastWorkingDay.localeCompare(b.lastWorkingDay);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, rows, search, statusFilter, view]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const selected = useMemo(
    () => (selectedId ? rows.find((row) => row.id === selectedId) ?? null : null),
    [rows, selectedId],
  );

  const hasFilters =
    Boolean(search.trim()) || statusFilter !== "ALL" || deptFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setDeptFilter("ALL");
    setPage(1);
  };

  const handleWorkHandover = async (id: string, complete: boolean) => {
    if (!userId || !role) return;
    setBusyWorkId(id);
    try {
      await work.mutateAsync({
        id,
        actorUserId: userId,
        actorRole: role,
        complete,
      });
    } catch {
      // toast handled
    } finally {
      setBusyWorkId((current) => (current === id ? null : current));
    }
  };

  return (
    <section className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OffboardingKpi
          label="Total Offboarding"
          value={stats.total}
          sub={isSupervisorView ? "Department team exits" : "Active campus exits"}
          icon={LogOut}
          active={statusFilter === "ALL"}
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
        />
        <OffboardingKpi
          label="Action Required"
          value={stats.urgent}
          sub="Needs your handover step"
          icon={AlertTriangle}
          tone="rose"
          active={statusFilter === "ACTION_NEEDED"}
          onClick={() => {
            setStatusFilter("ACTION_NEEDED");
            setPage(1);
          }}
        />
        <OffboardingKpi
          label="In Notice / Handover"
          value={stats.inProgress}
          sub="Withdrawal open or confirmed"
          icon={Clock3}
          tone="amber"
          active={statusFilter === "CONFIRMED"}
          onClick={() => {
            setStatusFilter("CONFIRMED");
            setPage(1);
          }}
        />
        <OffboardingKpi
          label="Ready / Resigned"
          value={stats.readyOrResigned}
          sub="All handovers completed"
          icon={CheckCircle2}
          tone="emerald"
          active={statusFilter === "COMPLETED"}
          onClick={() => {
            setStatusFilter("COMPLETED");
            setPage(1);
          }}
        />
      </div>

      {/* Scannable Queue Container */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isSupervisorView ? "Team Offboarding" : "Offboarding Queue"}
            </h2>
            <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
              {isSupervisorView
                ? "Track notice periods and manage work handovers. Click any row for full exit timeline."
                : "Resignation records, notice remaining, and handover clearances. Click any row for full details."}
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Showing {filtered.length} of {rows.length}
          </span>
        </div>

        {/* Search & Filter Bar */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search employee name, Staff ID, department, or designation…"
              className="h-9 pl-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as OffboardingFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="ACTION_NEEDED">Action needed</SelectItem>
                <SelectItem value="WITHDRAWAL_OPEN">Withdrawal open</SelectItem>
                <SelectItem value="CONFIRMED">Permanent resignation</SelectItem>
                <SelectItem value="COMPLETED">Ready for HR</SelectItem>
                <SelectItem value="RESIGNED">Resigned</SelectItem>
              </SelectContent>
            </Select>

            {departments.length > 0 && (
              <Select
                value={deptFilter}
                onValueChange={(value) => {
                  setDeptFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All departments</SelectItem>
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
              >
                <X className="size-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {query.isLoading ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : query.isError ? (
          <p className="mt-4 text-sm text-rose-600">
            Could not load offboarding records.
          </p>
        ) : filtered.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-6 py-10 text-center dark:border-border">
            <LogOut className="mx-auto size-7 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              {hasFilters ? "No offboarding records match these filters" : "No active resignations"}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Scannable Table */}
            <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200/80 dark:border-border md:block">
              <div className="overflow-x-auto">
                <table className="min-w-[860px] w-full text-left">
                  <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
                    <tr>
                      <th className="px-3.5 py-2.5">Employee</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Last Working Day</th>
                      <th className="px-3.5 py-2.5">Handover Clearances</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs dark:divide-border/70">
                    {pageRows.map((row) => {
                      const info = actionInfoFor(row);
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedId(row.id)}
                          className="cursor-pointer transition-colors hover:bg-muted/50"
                        >
                          <td className="px-3.5 py-2.5 align-middle">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatStaffCardName(row.user)}
                              </p>
                              {info.needsMyAction && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                                  Urgent
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {row.user.employeeId ? `ID ${row.user.employeeId}` : "No ID"}
                              {row.user.department?.name
                                ? ` · ${row.user.department.name}`
                                : ""}
                              {row.user.designation ? ` · ${row.user.designation}` : ""}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                              {RESIGNATION_STATUS_LABELS[row.status]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              {row.lastWorkingDay}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {row.remainingNoticeDays} working day
                              {row.remainingNoticeDays === 1 ? "" : "s"} left
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5 align-middle">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                <div
                                  className="h-full rounded-full bg-emerald-500"
                                  style={{ width: `${row.progressPercent}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                {row.progressPercent}%
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <span
                                className={cn(
                                  "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                                  stageDot(row.workHandoverStatus),
                                )}
                              >
                                Work
                              </span>
                              <span
                                className={cn(
                                  "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                                  stageDot(row.adminHandoverStatus),
                                )}
                              >
                                Admin
                              </span>
                              <span
                                className={cn(
                                  "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                                  stageDot(row.itHandoverStatus),
                                )}
                              >
                                IT
                              </span>
                            </div>
                          </td>
                          <td
                            className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {info.canStartWork && (
                                <WriteButton
                                  pending={busyWorkId === row.id}
                                  className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold"
                                  onClick={() => handleWorkHandover(row.id, false)}
                                >
                                  <Handshake className="size-3.5" />
                                  Start work
                                </WriteButton>
                              )}
                              {info.canCompleteWork && (
                                <WriteButton
                                  pending={busyWorkId === row.id}
                                  className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold"
                                  onClick={() => handleWorkHandover(row.id, true)}
                                >
                                  <Handshake className="size-3.5" />
                                  Complete work
                                </WriteButton>
                              )}
                              {info.canConfirmAdmin && (
                                <WriteButton
                                  className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold"
                                  onClick={() => {
                                    setAssetState({});
                                    setHandoverTarget({ row, kind: "admin" });
                                  }}
                                >
                                  <Package className="size-3.5" />
                                  Admin handover
                                </WriteButton>
                              )}
                              {info.canConfirmIt && (
                                <WriteButton
                                  className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold"
                                  onClick={() => {
                                    setAssetState({});
                                    setHandoverTarget({ row, kind: "it" });
                                  }}
                                >
                                  <Laptop className="size-3.5" />
                                  IT handover
                                </WriteButton>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedId(row.id)}
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium"
                              >
                                <Eye className="size-3.5" />
                                Details
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Compact Cards */}
            <ul className="mt-4 space-y-2.5 md:hidden">
              {pageRows.map((row) => {
                const info = actionInfoFor(row);
                return (
                  <li
                    key={row.id}
                    onClick={() => setSelectedId(row.id)}
                    className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatStaffCardName(row.user)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Last day {row.lastWorkingDay} · {row.progressPercent}% complete
                        </p>
                      </div>
                      {info.needsMyAction && (
                        <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                          Urgent
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-2.5 flex flex-wrap gap-1.5"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {info.canStartWork && (
                        <WriteButton
                          pending={busyWorkId === row.id}
                          className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold"
                          onClick={() => handleWorkHandover(row.id, false)}
                        >
                          Start work handover
                        </WriteButton>
                      )}
                      {info.canCompleteWork && (
                        <WriteButton
                          pending={busyWorkId === row.id}
                          className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold"
                          onClick={() => handleWorkHandover(row.id, true)}
                        >
                          Complete work handover
                        </WriteButton>
                      )}
                      {info.canConfirmAdmin && (
                        <WriteButton
                          className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold"
                          onClick={() => {
                            setAssetState({});
                            setHandoverTarget({ row, kind: "admin" });
                          }}
                        >
                          Admin handover
                        </WriteButton>
                      )}
                      {info.canConfirmIt && (
                        <WriteButton
                          className="btn-primary h-8 rounded-lg px-2.5 text-xs font-semibold"
                          onClick={() => {
                            setAssetState({});
                            setHandoverTarget({ row, kind: "it" });
                          }}
                        >
                          IT handover
                        </WriteButton>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {pageCount > 1 && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-border">
                <span>
                  Page {safePage} of {pageCount} ({filtered.length} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= pageCount}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Offboarding Full Timeline Detail Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {selected && (() => {
            const info = actionInfoFor(selected);
            return (
              <>
                <DialogHeader>
                  <DialogTitle>
                    Offboarding · {formatStaffCardName(selected.user)}
                  </DialogTitle>
                  <DialogDescription>
                    Joined {selected.user.joinedAt ? selected.user.joinedAt.slice(0, 10) : "—"} · Notice stage{" "}
                    {selected.noticeStage.replaceAll("_", " ").toLowerCase()}
                  </DialogDescription>
                </DialogHeader>
                <ResignationProgress row={selected} userId={userId ?? ""} />
                {(info.canStartWork ||
                  info.canCompleteWork ||
                  info.canConfirmAdmin ||
                  info.canConfirmIt ||
                  info.waitingAdminForIt) && (
                  <DialogFooter className="gap-2">
                    {info.canStartWork && (
                      <WriteButton
                        pending={busyWorkId === selected.id}
                        className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        onClick={() => handleWorkHandover(selected.id, false)}
                      >
                        <Handshake className="size-4" />
                        Start work handover
                      </WriteButton>
                    )}
                    {info.canCompleteWork && (
                      <WriteButton
                        pending={busyWorkId === selected.id}
                        className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        onClick={() => handleWorkHandover(selected.id, true)}
                      >
                        <Handshake className="size-4" />
                        Complete work handover
                      </WriteButton>
                    )}
                    {info.canConfirmAdmin && (
                      <WriteButton
                        className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        onClick={() => {
                          setAssetState({});
                          setHandoverTarget({ row: selected, kind: "admin" });
                        }}
                      >
                        <Package className="size-4" />
                        Administration asset handover
                      </WriteButton>
                    )}
                    {info.waitingAdminForIt && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssetState({});
                          setHandoverTarget({
                            row: selected,
                            kind: "it",
                            readOnly: true,
                          });
                        }}
                        className="btn-outline inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-sm font-medium"
                      >
                        <Lock className="size-4 text-amber-600" />
                        Preview IT assets (waiting for Admin handover)
                      </button>
                    )}
                    {info.canConfirmIt && (
                      <WriteButton
                        className="btn-primary inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold"
                        onClick={() => {
                          setAssetState({});
                          setHandoverTarget({ row: selected, kind: "it" });
                        }}
                      >
                        <Laptop className="size-4" />
                        IT asset handover
                      </WriteButton>
                    )}
                  </DialogFooter>
                )}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Asset Handover Confirmation Dialog */}
      <Dialog
        open={Boolean(handoverTarget)}
        onOpenChange={(open) => !open && setHandoverTarget(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>
                {handoverTarget?.kind === "it"
                  ? "IT asset handover"
                  : "Administration asset handover"}
              </span>
              {handoverTarget && (
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  {formatStaffCardName(handoverTarget.row.user)}
                  {handoverTarget.row.user.employeeId
                    ? ` · ID ${handoverTarget.row.user.employeeId}`
                    : ""}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {handoverTarget?.readOnly
                ? "Previewing currently assigned IT assets. IT return confirmation unlocks once Administration completes Non-IT asset handover."
                : "Compare each assigned item against the employee's signed assignment sheet, verify return status (or flag damaged / missing exceptions), then confirm to return items to inventory."}
            </DialogDescription>
          </DialogHeader>

          {handoverTarget?.readOnly && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <Lock className="mt-0.5 size-4 shrink-0" />
              <span>
                Administration (Non-IT) asset handover must be completed first before IT can finalize returns.
              </span>
            </div>
          )}

          {assetsQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          ) : (assetsQuery.data?.length ?? 0) === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-border">
              No assigned assets in this category.
              {!handoverTarget?.readOnly
                ? " Click submit to mark handover complete."
                : ""}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2">
                <span className="font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {assetsQuery.data?.length ?? 0} assigned item
                  {(assetsQuery.data?.length ?? 0) === 1 ? "" : "s"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!handoverTarget || !assetsQuery.data?.length) return;
                      const isIt = handoverTarget.kind === "it";
                      const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
                      try {
                        await downloadAssetDocumentPdf({
                          kind: "CURRENT_ASSIGNMENT",
                          documentNo: `OFF-${isIt ? "IT" : "ADM"}-${handoverTarget.row.user.employeeId || "EMP"}-${stamp}`,
                          logoUrl: settingsQuery.data?.campusLogoUrl,
                          employee: {
                            fullName: handoverTarget.row.user.fullName,
                            firstName: handoverTarget.row.user.firstName,
                            lastName: handoverTarget.row.user.lastName,
                            employeeId: handoverTarget.row.user.employeeId,
                            departmentName: handoverTarget.row.user.department?.name,
                          },
                          issuedByName: actor.user
                            ? formatStaffCardName(actor.user)
                            : isIt
                              ? "Digital Infrastructure"
                              : "Admin & Logistics",
                          assets: assetsQuery.data.map((row) => ({
                            assetCode: row.asset.assetCode,
                            name: row.asset.name,
                            type: row.asset.type,
                            serialNumber: row.asset.serialNumber ?? "N/A",
                            condition: row.asset.condition ?? "GOOD",
                            assignedAt: row.assignedAt,
                          })),
                          categoryLabel: isIt ? "IT" : "Non-IT",
                        });
                        toast.success("Verification sheet downloaded");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Could not download PDF");
                      }
                    }}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
                  >
                    <Printer className="size-3.5" />
                    Print List
                  </button>
                  {!handoverTarget?.readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, HandoverItemUiState> = {};
                        for (const item of assetsQuery.data ?? []) {
                          const prev = assetState[item.assignmentId];
                          next[item.assignmentId] = {
                            outcome: "RETURNED",
                            condition:
                              prev?.condition && prev.condition !== "DAMAGED"
                                ? prev.condition
                                : item.asset.condition && item.asset.condition !== "DAMAGED"
                                  ? item.asset.condition
                                  : "GOOD",
                            notes: prev?.notes ?? "",
                          };
                        }
                        setAssetState(next);
                      }}
                      className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
                    >
                      <CheckCheck className="size-3.5 text-emerald-600" />
                      Mark all returned
                    </button>
                  )}
                </div>
              </div>

              <ul className="space-y-3">
                {assetsQuery.data?.map((item) => {
                  const defaultCond: AssetCondition =
                    item.asset.condition && item.asset.condition !== "DAMAGED"
                      ? item.asset.condition
                      : "GOOD";
                  const state: HandoverItemUiState = assetState[item.assignmentId] ?? {
                    outcome: "PENDING",
                    condition: defaultCond,
                    notes: "",
                  };
                  const hasSerial =
                    Boolean(item.asset.serialNumber?.trim()) &&
                    item.asset.serialNumber?.trim().toUpperCase() !== "N/A";
                  const needsNote =
                    state.outcome === "DAMAGED" || state.outcome === "EXCEPTION";

                  return (
                    <li
                      key={item.assignmentId}
                      className={cn(
                        "rounded-xl border p-3 transition-colors",
                        state.outcome === "RETURNED"
                          ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
                          : state.outcome === "DAMAGED"
                            ? "border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/25"
                            : state.outcome === "EXCEPTION"
                              ? "border-rose-300 bg-rose-50/50 dark:border-rose-800 dark:bg-rose-950/25"
                              : "border-slate-200/80 dark:border-border",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                            <span className="font-mono text-xs text-slate-500">
                              {item.asset.assetCode}
                            </span>{" "}
                            · {item.asset.name}
                          </p>
                          <p className="mt-0.5 font-sans text-xs text-slate-500">
                            {item.asset.type} · {item.asset.brand} {item.asset.model}
                            {hasSerial ? (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                · <Hash className="size-2.5" />
                                {item.asset.serialNumber}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        {item.asset.condition && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                            Recorded: {ASSET_CONDITION_LABELS[item.asset.condition]}
                          </span>
                        )}
                      </div>

                      {!handoverTarget?.readOnly && (
                        <>
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                {
                                  id: "RETURNED",
                                  label: "Returned",
                                  active:
                                    "border-emerald-600 bg-emerald-600 text-white",
                                },
                                {
                                  id: "DAMAGED",
                                  label: "Returned Damaged",
                                  active:
                                    "border-amber-600 bg-amber-600 text-white",
                                },
                                {
                                  id: "EXCEPTION",
                                  label: "Not Returned / Exception",
                                  active: "border-rose-600 bg-rose-600 text-white",
                                },
                              ] as const
                            ).map((choice) => (
                              <button
                                key={choice.id}
                                type="button"
                                onClick={() =>
                                  setAssetState((current) => ({
                                    ...current,
                                    [item.assignmentId]: {
                                      ...state,
                                      outcome: choice.id,
                                      condition:
                                        choice.id === "DAMAGED"
                                          ? "DAMAGED"
                                          : state.condition === "DAMAGED"
                                            ? defaultCond
                                            : state.condition,
                                    },
                                  }))
                                }
                                className={cn(
                                  "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                                  state.outcome === choice.id
                                    ? choice.active
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-muted dark:border-border dark:bg-card dark:text-slate-300",
                                )}
                              >
                                {choice.label}
                              </button>
                            ))}

                            {state.outcome === "RETURNED" && (
                              <select
                                value={state.condition}
                                onChange={(e) =>
                                  setAssetState((current) => ({
                                    ...current,
                                    [item.assignmentId]: {
                                      ...state,
                                      condition: e.target.value as AssetCondition,
                                    },
                                  }))
                                }
                                className="h-8 rounded-lg border border-input bg-card px-2 text-xs outline-none sm:ml-auto"
                                aria-label={`Return condition for ${item.asset.assetCode}`}
                              >
                                <option value="EXCELLENT">Excellent</option>
                                <option value="GOOD">Good</option>
                                <option value="FAIR">Fair</option>
                              </select>
                            )}
                          </div>

                          <Textarea
                            className="mt-2"
                            rows={2}
                            placeholder={
                              state.outcome === "DAMAGED"
                                ? "Required: describe damage found on return…"
                                : state.outcome === "EXCEPTION"
                                  ? "Required: explain why item was not returned (flagged for HR)…"
                                  : "Optional condition / handover notes…"
                            }
                            value={state.notes}
                            onChange={(event) =>
                              setAssetState((current) => ({
                                ...current,
                                [item.assignmentId]: {
                                  ...state,
                                  notes: event.target.value,
                                },
                              }))
                            }
                          />
                          {needsNote && !state.notes.trim() && (
                            <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              An exception note is required before confirming.
                            </p>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <DialogFooter>
            {handoverTarget?.readOnly ? (
              <button
                type="button"
                onClick={() => setHandoverTarget(null)}
                className="btn-outline h-9 rounded-lg px-4 text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            ) : (
              <WriteButton
                pending={handover.isPending}
                className="btn-primary h-11 w-full rounded-xl px-4 text-sm font-medium sm:h-9 sm:w-auto"
                onClick={async () => {
                  if (!handoverTarget || !userId || !role) return;
                  const assignedRows = assetsQuery.data ?? [];
                  const payloadItems: HandoverConfirmItemPayload[] = [];
                  for (const item of assignedRows) {
                    const st = assetState[item.assignmentId];
                    if (!st || st.outcome === "PENDING") {
                      toast.error(
                        `Verify return status for ${item.asset.assetCode} before submitting`,
                      );
                      return;
                    }
                    if (
                      (st.outcome === "DAMAGED" || st.outcome === "EXCEPTION") &&
                      !st.notes.trim()
                    ) {
                      toast.error(
                        `Enter an exception note for ${item.asset.assetCode}`,
                      );
                      return;
                    }
                    payloadItems.push({
                      assignmentId: item.assignmentId,
                      returned: st.outcome !== "EXCEPTION",
                      condition:
                        st.outcome === "DAMAGED"
                          ? "DAMAGED"
                          : st.outcome === "RETURNED"
                            ? st.condition
                            : undefined,
                      exceptionFlag:
                        st.outcome === "DAMAGED" || st.outcome === "EXCEPTION",
                      notes: st.notes.trim() || undefined,
                    });
                  }
                  try {
                    await handover.mutateAsync({
                      id: handoverTarget.row.id,
                      actorUserId: userId,
                      actorRole: role,
                      kind: handoverTarget.kind,
                      items: payloadItems,
                    });
                    setHandoverTarget(null);
                  } catch {
                    // toast already shown
                  }
                }}
              >
                Confirm &amp; return verified items to inventory
              </WriteButton>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function OffboardingKpi({
  label,
  value,
  sub,
  icon: Icon,
  tone = "navy",
  active,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof LogOut;
  tone?: "navy" | "rose" | "amber" | "emerald";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "rose"
      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
      : tone === "amber"
        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
        : tone === "emerald"
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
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
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-sans text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          {sub}
        </p>
      </div>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", iconTone)}>
        <Icon className="size-5" />
      </span>
    </button>
  );
}
