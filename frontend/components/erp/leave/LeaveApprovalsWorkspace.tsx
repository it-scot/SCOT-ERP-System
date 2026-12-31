"use client";

import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { HodAnnualLeavePanel } from "@/components/erp/leave/HodAnnualLeavePanel";
import { HrAnnualLeavePanel } from "@/components/erp/leave/HrAnnualLeavePanel";
import { LeaveApprovalQueue } from "@/components/erp/leave/LeaveApprovalQueue";
import { LeaveDrawer } from "@/components/erp/leave/LeaveDrawer";
import { LeaveRejectDialog } from "@/components/erp/leave/LeaveRejectDialog";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import {
  useHodApproveLeave,
  useHodPendingLeaves,
  useHodRejectLeave,
  useHrPendingLeaves,
} from "@/hooks/use-leave";
import { canAccessLeaveApprovals } from "@/lib/dashboard-view";
import { Input } from "@/components/ui/input";
import {
  APPLY_LEAVE_TYPES,
  LEAVE_TYPE_LABELS,
  formatLeaveStaffName,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
} from "@/lib/leave";
import { cn } from "@/lib/utils";

/** Apply types plus legacy Half day / Short leave for register filters. */
const LEAVE_FILTER_TYPES: LeaveType[] = [...APPLY_LEAVE_TYPES, "HALF_DAY", "SHORT_LEAVE"];
const LEAVE_PAGE_SIZE = 20;

export function LeaveApprovalsWorkspace({
  embedded = false,
}: {
  /** When true (COO Approvals → Leave tab), skip page chrome and use /approvals?tab=leave URLs. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const isHr = view === "HR";
  const isCoo = view === "COO";
  const isSupervisorQueue = canAccessLeaveApprovals(view) && !isHr;
  const subTabCounts = useSubTabNotificationCounts(userId, view);

  const [departmentId, setDepartmentId] = useState("");
  const [type, setType] = useState<LeaveType | "">("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "DECLINED" | LeaveStatus>("ALL");
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [held, setHeld] = useState<LeaveRequest | null>(null);
  const selectedId = searchParams.get("id");
  const hrTab = isHr && searchParams.get("tab") === "annual" ? "annual" : "register";
  const urlTeamAnnual = embedded
    ? searchParams.get("subtab") === "annual"
    : searchParams.get("tab") === "annual";
  const [teamTab, setTeamTab] = useState<"requests" | "annual">(
    urlTeamAnnual ? "annual" : "requests",
  );
  const activeTab = isHr ? hrTab : teamTab === "annual" ? "annual" : "register";

  useEffect(() => {
    if (isHr) return;
    setTeamTab(urlTeamAnnual ? "annual" : "requests");
  }, [isHr, urlTeamAnnual]);

  const switchTeamTab = (next: "requests" | "annual") => {
    setTeamTab(next);
    if (embedded) {
      router.replace(
        next === "annual"
          ? "/approvals?tab=leave&subtab=annual"
          : "/approvals?tab=leave",
      );
    } else {
      router.replace(
        next === "annual"
          ? "/leaves/approvals?tab=annual"
          : "/leaves/approvals",
      );
    }
  };

  const supervisorQuery = useHodPendingLeaves(isSupervisorQueue ? userId : null);
  const hrQuery = useHrPendingLeaves(isHr ? userId : null, {
    departmentId: departmentId || undefined,
    type: type || undefined,
  });
  const departmentsQuery = useDepartments();

  const supervisorApprove = useHodApproveLeave(userId);
  const supervisorReject = useHodRejectLeave(userId);

  useEffect(() => {
    if (!ready) return;
    // COO uses Approvals → Leave; send legacy /leaves/approvals there.
    if (isCoo && !embedded) {
      const id = searchParams.get("id");
      router.replace(id ? `/approvals?tab=leave&id=${id}` : "/approvals?tab=leave");
      return;
    }
    if (!canAccessLeaveApprovals(view)) router.replace("/");
  }, [embedded, isCoo, ready, router, searchParams, view]);

  const items = useMemo(() => {
    const rows = isHr ? (hrQuery.data?.items ?? []) : (supervisorQuery.data?.items ?? []);
    if (isHr || !userId) return rows;
    return rows.filter((row) => row.userId !== userId);
  }, [hrQuery.data?.items, isHr, supervisorQuery.data?.items, userId]);

  const leaveStats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let declined = 0;
    for (const row of items) {
      if (
        row.status === "PENDING_SUPERVISOR" ||
        row.status === "PENDING_HOD" ||
        row.status === "PENDING_HR"
      ) {
        pending += 1;
      } else if (row.status === "APPROVED") {
        approved += 1;
      } else {
        declined += 1;
      }
    }
    return { total: items.length, pending, approved, declined };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((row) => {
      if (statusFilter === "PENDING") {
        if (
          row.status !== "PENDING_SUPERVISOR" &&
          row.status !== "PENDING_HOD" &&
          row.status !== "PENDING_HR"
        ) {
          return false;
        }
      } else if (statusFilter === "DECLINED") {
        if (row.status !== "REJECTED" && row.status !== "CANCELLED") {
          return false;
        }
      } else if (statusFilter !== "ALL" && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        formatLeaveStaffName(row.user),
        row.user?.employeeId ?? "",
        row.user?.department?.name ?? "",
        LEAVE_TYPE_LABELS[row.type],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, search, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / LEAVE_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = useMemo(
    () =>
      filteredItems.slice(
        (safePage - 1) * LEAVE_PAGE_SIZE,
        safePage * LEAVE_PAGE_SIZE,
      ),
    [filteredItems, safePage],
  );
  const fromList = useMemo(
    () => items.find((row) => row.id === selectedId) ?? null,
    [items, selectedId],
  );
  const selected = fromList ?? (held?.id === selectedId ? held : null);
  const subordinateCount = supervisorQuery.data?.subordinateCount ?? 0;
  const loading = isHr ? hrQuery.isLoading : supervisorQuery.isLoading;
  const error = isHr ? hrQuery.isError : supervisorQuery.isError;
  const approvingId = supervisorApprove.isPending
    ? (supervisorApprove.variables ?? null)
    : null;

  const departments = useMemo(
    () => (departmentsQuery.data ?? []).filter((row) => row.isActive !== false),
    [departmentsQuery.data],
  );

  const pageTitle = isHr ? "Leave" : "Leave Approvals";

  const listHref = embedded
    ? "/approvals?tab=leave"
    : "/leaves/approvals";
  const detailHref = (id: string) =>
    embedded ? `/approvals?tab=leave&id=${id}` : `/leaves/approvals?id=${id}`;

  const open = (row: LeaveRequest) => {
    setHeld(row);
    router.push(detailHref(row.id));
  };

  const close = () => {
    setHeld(null);
    router.push(listHref);
  };

  const approve = async (row: LeaveRequest) => {
    if (isHr) return;
    const updated = await supervisorApprove.mutateAsync(row.id);
    if (selectedId === updated.id) setHeld(updated);
  };

  if (!ready || (!embedded && isCoo) || !canAccessLeaveApprovals(view)) {
    return <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />;
  }

  if (
    isSupervisorQueue &&
    view !== "HOD" &&
    view !== "COO" &&
    !supervisorQuery.isLoading &&
    subordinateCount === 0
  ) {
    const empty = (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
        <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
          You do not have direct reports
        </p>
        <p className="mt-1 font-sans text-xs text-slate-500">
          Leave approvals appear here only for staff who report to you as their supervisor.
        </p>
      </div>
    );
    if (embedded) return empty;
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow={actor.workspace.eyebrow} title={pageTitle} />
        {empty}
      </div>
    );
  }

  const body = (
    <>
      {!embedded && (
        <PageHeader eyebrow={actor.workspace.eyebrow} title={pageTitle}>
          <p className="font-sans text-sm text-slate-500">
            {isHr ? `${items.length} requests` : `${items.length} pending`}
          </p>
        </PageHeader>
      )}
      {embedded && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
          {items.length} pending · Approve to deduct the leave balance, or decline with a reason
          the employee will see.
        </p>
      )}
      {isHr && !embedded && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-border">
          <button
            type="button"
            onClick={() => router.replace("/leaves/approvals")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              hrTab === "register"
                ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-muted"
            }`}
          >
            Leave Register
            <TabNotificationBell
              count={subTabCounts["leaves-approvals:register"] ?? 0}
              variant="inline"
            />
          </button>
          <button
            type="button"
            onClick={() => router.replace("/leaves/approvals?tab=annual")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              hrTab === "annual"
                ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-muted"
            }`}
          >
            Annual Leave Submissions
            <TabNotificationBell
              count={subTabCounts["leaves-approvals:annual"] ?? 0}
              variant="inline"
            />
          </button>
        </div>
      )}

      {!isHr && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-3 dark:border-border">
          <button
            type="button"
            onClick={() => switchTeamTab("requests")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              teamTab === "requests"
                ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-muted"
            }`}
          >
            Leave Requests
            <TabNotificationBell
              count={subTabCounts["leaves-approvals:register"] ?? 0}
              variant="inline"
            />
          </button>
          <button
            type="button"
            onClick={() => switchTeamTab("annual")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              teamTab === "annual"
                ? "bg-[#071b3c] text-white dark:bg-[#f4b700] dark:text-[#071b3c]"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-muted"
            }`}
          >
            Team Annual Leave Plans
            <TabNotificationBell
              count={subTabCounts["leaves-approvals:annual"] ?? 0}
              variant="inline"
            />
          </button>
        </div>
      )}

      {activeTab === "annual" && userId ? (
        isHr ? (
          <HrAnnualLeavePanel actorUserId={userId} />
        ) : (
          <HodAnnualLeavePanel actorUserId={userId} />
        )
      ) : (
        <>
      {!embedded && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
          {isHr
            ? "View-only campus leave register. Approval and rejection are handled by each staff member’s supervisor."
            : "Approve to deduct the leave balance, or decline with a reason the employee will see."}
        </p>
      )}

      {/* Leave KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <LeaveKpi
          label="Total Requests"
          value={leaveStats.total}
          icon={CalendarDays}
          active={statusFilter === "ALL"}
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
        />
        <LeaveKpi
          label="Pending"
          value={leaveStats.pending}
          icon={Clock3}
          tone="amber"
          active={statusFilter === "PENDING"}
          onClick={() => {
            setStatusFilter("PENDING");
            setPage(1);
          }}
        />
        <LeaveKpi
          label="Approved"
          value={leaveStats.approved}
          icon={CheckCircle2}
          tone="emerald"
          active={statusFilter === "APPROVED"}
          onClick={() => {
            setStatusFilter("APPROVED");
            setPage(1);
          }}
        />
        <LeaveKpi
          label="Rejected / Cancelled"
          value={leaveStats.declined}
          icon={XCircle}
          tone="rose"
          active={statusFilter === "DECLINED"}
          onClick={() => {
            setStatusFilter("DECLINED");
            setPage(1);
          }}
        />
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search staff name, Staff ID, department, or leave type…"
            className="h-9 pl-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(
                event.target.value as "ALL" | "PENDING" | "DECLINED" | LeaveStatus,
              );
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="DECLINED">Rejected / Cancelled</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          {isHr && (
            <>
              <select
                value={departmentId}
                onChange={(event) => {
                  setDepartmentId(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by department"
                className="h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">All departments</option>
                {departments.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <select
                value={type}
                onChange={(event) => {
                  setType(event.target.value as LeaveType | "");
                  setPage(1);
                }}
                aria-label="Filter by leave type"
                className="h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">All types</option>
                {LEAVE_FILTER_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {LEAVE_TYPE_LABELS[value]}
                  </option>
                ))}
              </select>
            </>
          )}
          {(search.trim() || statusFilter !== "ALL" || departmentId || type) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                setDepartmentId("");
                setType("");
                setPage(1);
              }}
              className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
            >
              <X className="size-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      <LeaveApprovalQueue
        items={pageItems}
        loading={loading}
        error={error}
        mode={isHr ? "hr" : "hod"}
        approvingId={approvingId}
        onOpen={open}
        onApprove={(row) => void approve(row)}
        onReject={setRejecting}
      />

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/90 px-4 py-2.5 text-xs text-slate-500 dark:border-border dark:bg-card/90">
          <span>
            Page {safePage} of {pageCount} ({filteredItems.length} requests)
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

      <LeaveDrawer
        request={selected}
        userId={selected?.userId ?? ""}
        actorUserId={userId}
        mode="review"
        reviewFor={isHr ? "hr" : "hod"}
        approveLabel="Approve"
        approving={Boolean(selected && approvingId === selected.id)}
        onClose={close}
        onApprove={
          isHr || !selected ? undefined : () => void approve(selected)
        }
        onReject={isHr || !selected ? undefined : () => setRejecting(selected)}
      />

      {!isHr && (
        <LeaveRejectDialog
          request={rejecting}
          pending={supervisorReject.isPending}
          onClose={() => setRejecting(null)}
          onConfirm={async (reason) => {
            if (!rejecting) return;
            const updated = await supervisorReject.mutateAsync({
              id: rejecting.id,
              reason,
            });
            if (selectedId === updated.id) setHeld(updated);
            setRejecting(null);
          }}
        />
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-5">{body}</div>;
  }

  return <div className="mx-auto max-w-7xl space-y-5">{body}</div>;
}

function LeaveKpi({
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
  tone?: "navy" | "amber" | "emerald" | "rose";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "amber"
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        : tone === "rose"
          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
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
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", iconTone)}>
        <Icon className="size-5" />
      </span>
    </button>
  );
}
