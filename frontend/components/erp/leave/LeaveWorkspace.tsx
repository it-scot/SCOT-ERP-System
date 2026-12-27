"use client";

import { CalendarPlus } from "lucide-react";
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
import type {
  AnnualLeaveQuarterBlock,
  MyAnnualLeavePlanResponse,
} from "@/lib/annual-leave-submission";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";
import type { LeaveRequest } from "@/lib/leave";

export function LeaveWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const detail = actor.detail;
  const year = new Date().getFullYear();
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyQuarter, setApplyQuarter] = useState<{
    quarterIndex: number;
    targetYear: number;
  } | null>(null);
  const [annualDialog, setAnnualDialog] = useState<{
    plan: MyAnnualLeavePlanResponse;
    changeQuarter?: AnnualLeaveQuarterBlock | null;
  } | null>(null);
  const selectedId = searchParams.get("id");
  const applyFromUrl = searchParams.get("apply") === "1";
  const annualFromUrl = searchParams.get("annual") === "1";
  const annualQuarterParam = Number(searchParams.get("annualQuarter") || 0) || null;
  const annualYearParam = Number(searchParams.get("annualYear") || searchParams.get("year") || 0) || null;

  const balancesQuery = useMyLeaveBalances(userId, year);
  const requestsQuery = useMyLeaveRequests(userId);
  const currentAnnualPlanQuery = useMyAnnualLeavePlan(userId, year);
  const nextAnnualPlanQuery = useMyAnnualLeavePlan(userId, year + 1);
  const requests = requestsQuery.data ?? [];
  useSyncLeaveBalancesOnStatusChange(userId, requestsQuery.data);
  const selected = useMemo(
    () => requests.find((row) => row.id === selectedId) ?? null,
    [requests, selectedId],
  );

  useEffect(() => {
    if (!ready) return;
    if (!canAccessEmployeeSelfService(view)) router.replace("/");
  }, [ready, router, view]);

  useEffect(() => {
    if (applyFromUrl) {
      if (annualQuarterParam) {
        setApplyQuarter({
          quarterIndex: annualQuarterParam,
          targetYear: annualYearParam ?? year,
        });
      }
      setApplyOpen(true);
    }
  }, [annualQuarterParam, annualYearParam, applyFromUrl, year]);

  useEffect(() => {
    if (!annualFromUrl || annualDialog) return;
    const preferred =
      annualYearParam === year
        ? currentAnnualPlanQuery.data
        : annualYearParam === year + 1
          ? nextAnnualPlanQuery.data
          : nextAnnualPlanQuery.data?.window || nextAnnualPlanQuery.data?.submission
            ? nextAnnualPlanQuery.data
            : currentAnnualPlanQuery.data;
    if (preferred) setAnnualDialog({ plan: preferred, changeQuarter: null });
  }, [
    annualDialog,
    annualFromUrl,
    annualYearParam,
    currentAnnualPlanQuery.data,
    nextAnnualPlanQuery.data,
    year,
  ]);

  const open = (row: LeaveRequest) => {
    router.push(`/leaves?id=${row.id}`);
  };

  const openApply = () => {
    setApplyQuarter(null);
    setApplyOpen(true);
    if (selectedId) router.replace("/leaves");
  };

  const openProceedQuarter = (
    quarter: AnnualLeaveQuarterBlock,
    targetYear: number,
  ) => {
    setApplyQuarter({ quarterIndex: quarter.quarterIndex, targetYear });
    setApplyOpen(true);
  };

  const closeApply = () => {
    setApplyOpen(false);
    setApplyQuarter(null);
    if (applyFromUrl) router.replace("/leaves");
  };

  if (!ready || !canAccessEmployeeSelfService(view)) return <LeaveSkeleton />;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="My Leaves">
        <button
          type="button"
          onClick={openApply}
          className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <CalendarPlus className="size-4" />
          Apply leave
        </button>
      </PageHeader>

      <LeaveBalanceStrip data={balancesQuery.data} loading={balancesQuery.isLoading} />

      {currentAnnualPlanQuery.data && (
        <AnnualLeaveBanner
          plan={currentAnnualPlanQuery.data}
          onOpen={() =>
            setAnnualDialog({
              plan: currentAnnualPlanQuery.data!,
              changeQuarter: null,
            })
          }
          onProceedQuarter={openProceedQuarter}
          onChangeQuarter={(q) =>
            setAnnualDialog({
              plan: currentAnnualPlanQuery.data!,
              changeQuarter: q,
            })
          }
        />
      )}

      {nextAnnualPlanQuery.data && (
        <AnnualLeaveBanner
          plan={nextAnnualPlanQuery.data}
          onOpen={() =>
            setAnnualDialog({
              plan: nextAnnualPlanQuery.data!,
              changeQuarter: null,
            })
          }
          onProceedQuarter={openProceedQuarter}
          onChangeQuarter={(q) =>
            setAnnualDialog({
              plan: nextAnnualPlanQuery.data!,
              changeQuarter: q,
            })
          }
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
          initialType={applyQuarter ? "ANNUAL" : undefined}
          initialAnnualQuarter={applyQuarter?.quarterIndex ?? null}
          initialAnnualYear={applyQuarter?.targetYear ?? null}
          onClose={closeApply}
        />
      )}

      {userId && annualDialog && (
        <AnnualLeaveSubmissionDialog
          open={Boolean(annualDialog)}
          onOpenChange={(next) => {
            if (!next) {
              setAnnualDialog(null);
              if (annualFromUrl) router.replace("/leaves");
            }
          }}
          userId={userId}
          plan={annualDialog.plan}
          changeQuarter={annualDialog.changeQuarter ?? null}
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
