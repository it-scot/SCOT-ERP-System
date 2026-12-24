"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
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
import {
  APPLY_LEAVE_TYPES,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
  type LeaveType,
} from "@/lib/leave";

/** Apply types plus legacy Half day / Short leave for register filters. */
const LEAVE_FILTER_TYPES: LeaveType[] = [...APPLY_LEAVE_TYPES, "HALF_DAY", "SHORT_LEAVE"];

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
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [held, setHeld] = useState<LeaveRequest | null>(null);
  const selectedId = searchParams.get("id");
  const hrTab = isHr && searchParams.get("tab") === "annual" ? "annual" : "register";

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

  useEffect(() => {
    if (fromList) setHeld(fromList);
  }, [fromList]);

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

  if (isSupervisorQueue && !supervisorQuery.isLoading && subordinateCount === 0) {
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

      {isHr && hrTab === "annual" && userId ? (
        <HrAnnualLeavePanel actorUserId={userId} />
      ) : (
        <>
      {!embedded && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
          {isHr
            ? "View-only campus leave register. Approval and rejection are handled by each staff member’s supervisor."
            : "Approve to deduct the leave balance, or decline with a reason the employee will see."}
        </p>
      )}

      {isHr && (
        <div className="flex flex-wrap gap-2">
          <select
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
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
            onChange={(event) => setType(event.target.value as LeaveType | "")}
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
        </div>
      )}

      <LeaveApprovalQueue
        items={items}
        loading={loading}
        error={error}
        mode={isHr ? "hr" : "hod"}
        approvingId={approvingId}
        onOpen={open}
        onApprove={(row) => void approve(row)}
        onReject={setRejecting}
      />
        </>
      )}

      <LeaveDrawer
        request={selected}
        userId={selected?.userId ?? ""}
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
