"use client";

import { CalendarPlus, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { AnnualLeaveBanner } from "@/components/erp/leave/AnnualLeaveBanner";
import { AnnualLeaveSubmissionDialog } from "@/components/erp/leave/AnnualLeaveSubmissionDialog";
import { ApplyLeaveDialog } from "@/components/erp/leave/ApplyLeaveDialog";
import { LeaveBalanceStrip } from "@/components/erp/leave/LeaveBalanceStrip";
import { LeaveDrawer } from "@/components/erp/leave/LeaveDrawer";
import { LeaveTable } from "@/components/erp/leave/LeaveTable";
import { useMyAnnualLeavePlan } from "@/hooks/use-annual-leave-submission";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useMyLeaveBalances,
  useMyLeaveRequests,
  useSyncLeaveBalancesOnStatusChange,
} from "@/hooks/use-leave";
import { usePolicies } from "@/hooks/use-policies";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";
import type { LeaveRequest } from "@/lib/leave";
import { policyHref } from "@/lib/policies";

export function LeaveWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const detail = actor.detail;
  const year = new Date().getFullYear();
  const [applyOpen, setApplyOpen] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(false);
  const selectedId = searchParams.get("id");
  const applyFromUrl = searchParams.get("apply") === "1";
  const annualFromUrl = searchParams.get("annual") === "1";

  const balancesQuery = useMyLeaveBalances(userId, year);
  const requestsQuery = useMyLeaveRequests(userId);
  const annualPlanQuery = useMyAnnualLeavePlan(userId);
  const policiesQuery = usePolicies(userId, actor.user?.role ?? null, {
    status: "APPROVED",
  });
  const requests = requestsQuery.data ?? [];
  useSyncLeaveBalancesOnStatusChange(userId, requestsQuery.data);
  const selected = useMemo(
    () => requests.find((row) => row.id === selectedId) ?? null,
    [requests, selectedId],
  );
  const leavePolicyHref = useMemo(() => {
    const approved = policiesQuery.data ?? [];
    const match = approved.find(
      (row) => row.type?.name?.trim().toLowerCase() === "leave policy",
    );
    return match ? policyHref(match.id) : "/policies";
  }, [policiesQuery.data]);

  useEffect(() => {
    if (!ready) return;
    if (!canAccessEmployeeSelfService(view)) router.replace("/");
  }, [ready, router, view]);

  useEffect(() => {
    if (applyFromUrl) setApplyOpen(true);
  }, [applyFromUrl]);

  useEffect(() => {
    if (annualFromUrl) setAnnualOpen(true);
  }, [annualFromUrl]);

  const open = (row: LeaveRequest) => {
    router.push(`/leaves?id=${row.id}`);
  };

  const openApply = () => {
    setApplyOpen(true);
    if (selectedId) router.replace("/leaves");
  };

  const closeApply = () => {
    setApplyOpen(false);
    if (applyFromUrl) router.replace("/leaves");
  };

  if (!ready || !canAccessEmployeeSelfService(view)) return <LeaveSkeleton />;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="My Leaves">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={leavePolicyHref}
            className="btn-outline inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <FileText className="size-4" />
            Leave Policy
          </Link>
          <button
            type="button"
            onClick={openApply}
            className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <CalendarPlus className="size-4" />
            Apply leave
          </button>
        </div>
      </PageHeader>

      <LeaveBalanceStrip data={balancesQuery.data} loading={balancesQuery.isLoading} />

      {annualPlanQuery.data && (
        <AnnualLeaveBanner
          plan={annualPlanQuery.data}
          onOpen={() => setAnnualOpen(true)}
        />
      )}

      {!userId ? (
        <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
          Sign-in identity is still loading.
        </p>
      ) : (
        <LeaveTable
          requests={requests}
          loading={requestsQuery.isLoading}
          error={requestsQuery.isError}
          onOpen={open}
        />
      )}

      {userId && (
        <LeaveDrawer
          request={selected}
          userId={userId}
          onClose={() => router.push("/leaves")}
        />
      )}

      {userId && (
        <ApplyLeaveDialog
          open={applyOpen}
          userId={userId}
          gender={detail?.gender}
          maritalStatus={detail?.maritalStatus}
          schedules={detail?.workSchedules}
          shift={detail?.shift}
          onClose={closeApply}
        />
      )}

      {userId && annualPlanQuery.data && (
        <AnnualLeaveSubmissionDialog
          open={annualOpen}
          onOpenChange={(next) => {
            setAnnualOpen(next);
            if (!next && annualFromUrl) router.replace("/leaves");
          }}
          userId={userId}
          plan={annualPlanQuery.data}
        />
      )}
    </div>
  );
}

function LeaveSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
