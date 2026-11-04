"use client";

import { AnimatePresence } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { LeaveApprovalQueue } from "@/components/erp/leave/LeaveApprovalQueue";
import { LeaveDrawer } from "@/components/erp/leave/LeaveDrawer";
import { LeaveRejectDialog } from "@/components/erp/leave/LeaveRejectDialog";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import {
  useHodApproveLeave,
  useHodPendingLeaves,
  useHodRejectLeave,
  useHrApproveLeave,
  useHrPendingLeaves,
  useHrRejectLeave,
} from "@/hooks/use-leave";
import { isStaffDashboard } from "@/lib/dashboard-view";
import { APPLY_LEAVE_TYPES, LEAVE_TYPE_LABELS, type LeaveRequest, type LeaveType } from "@/lib/leave";

export function LeaveApprovalsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const isHr = view === "HR";
  const isHodQueue = isStaffDashboard(view);

  const [departmentId, setDepartmentId] = useState("");
  const [type, setType] = useState<LeaveType | "">("");
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [held, setHeld] = useState<LeaveRequest | null>(null);
  const selectedId = searchParams.get("id");

  const hodQuery = useHodPendingLeaves(isHodQueue ? userId : null);
  const hrQuery = useHrPendingLeaves(isHr ? userId : null, {
    departmentId: departmentId || undefined,
    type: type || undefined,
  });
  const departmentsQuery = useDepartments();

  const hodApprove = useHodApproveLeave(userId);
  const hodReject = useHodRejectLeave(userId);
  const hrApprove = useHrApproveLeave(userId);
  const hrReject = useHrRejectLeave(userId);

  useEffect(() => {
    if (!ready) return;
    if (!isHodQueue && !isHr) router.replace("/");
  }, [isHodQueue, isHr, ready, router]);

  const items = useMemo(() => {
    const rows = isHr ? (hrQuery.data?.items ?? []) : (hodQuery.data?.items ?? []);
    if (isHr || !userId) return rows;
    return rows.filter((row) => row.userId !== userId);
  }, [hodQuery.data?.items, hrQuery.data?.items, isHr, userId]);
  const fromList = useMemo(
    () => items.find((row) => row.id === selectedId) ?? null,
    [items, selectedId],
  );
  const selected = fromList ?? (held?.id === selectedId ? held : null);
  const subordinateCount = hodQuery.data?.subordinateCount ?? 0;
  const loading = isHr ? hrQuery.isLoading : hodQuery.isLoading;
  const error = isHr ? hrQuery.isError : hodQuery.isError;
  const approvingId = isHr
    ? hrApprove.isPending
      ? (hrApprove.variables ?? null)
      : null
    : hodApprove.isPending
      ? (hodApprove.variables ?? null)
      : null;

  const departments = useMemo(
    () => (departmentsQuery.data ?? []).filter((row) => row.isActive !== false),
    [departmentsQuery.data],
  );

  useEffect(() => {
    if (fromList) setHeld(fromList);
  }, [fromList]);

  const open = (row: LeaveRequest) => {
    setHeld(row);
    router.push(`/leaves/approvals?id=${row.id}`);
  };

  const close = () => {
    setHeld(null);
    router.push("/leaves/approvals");
  };

  const approve = async (row: LeaveRequest) => {
    const updated = isHr
      ? await hrApprove.mutateAsync(row.id)
      : await hodApprove.mutateAsync(row.id);
    if (selectedId === updated.id) setHeld(updated);
  };

  if (!ready || (!isHodQueue && !isHr)) {
    return <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />;
  }

  if (isHodQueue && !hodQuery.isLoading && subordinateCount === 0) {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow={actor.workspace.eyebrow} title="Leave Approvals" />
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            You do not have direct reports
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500">
            Leave approvals appear here only for staff who report to you.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="Leave Approvals">
        <p className="font-sans text-sm text-slate-500">
          {items.length} pending
        </p>
      </PageHeader>
      <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
        {isHr
          ? "Final approval deducts the leave balance. Declining does not deduct."
          : "Approve to send the request to HR, or decline with a reason the employee will see."}
      </p>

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
            {APPLY_LEAVE_TYPES.map((value) => (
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

      <AnimatePresence>
        {selected && (
          <LeaveDrawer
            request={selected}
            userId={selected.userId}
            mode="review"
            reviewFor={isHr ? "hr" : "hod"}
            approveLabel={isHr ? "Final approve" : "Approve"}
            approving={approvingId === selected.id}
            onClose={close}
            onApprove={() => void approve(selected)}
            onReject={() => setRejecting(selected)}
          />
        )}
      </AnimatePresence>

      <LeaveRejectDialog
        request={rejecting}
        pending={isHr ? hrReject.isPending : hodReject.isPending}
        onClose={() => setRejecting(null)}
        onConfirm={async (reason) => {
          if (!rejecting) return;
          const updated = isHr
            ? await hrReject.mutateAsync({ id: rejecting.id, reason })
            : await hodReject.mutateAsync({ id: rejecting.id, reason });
          if (selectedId === updated.id) setHeld(updated);
          setRejecting(null);
        }}
      />
    </div>
  );
}
