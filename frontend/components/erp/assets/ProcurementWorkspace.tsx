"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { CooProcurementPanel } from "@/components/erp/assets/CooProcurementPanel";
import { FinanceProcurementPanel } from "@/components/erp/assets/FinanceProcurementPanel";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useProcurement, useUpdateProcurement } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";

export function ProcurementWorkspace({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const procurementQuery = useProcurement();
  const updateProcurement = useUpdateProcurement();
  const focusRequestId = searchParams.get("request");

  const isCoo = view === "COO";
  const isFinanceHod =
    view === "HOD" &&
    (actor.user?.department?.name ?? "").toLowerCase() === "finance";

  useEffect(() => {
    if (!ready || embedded) return;
    // COO uses the Approvals hub instead of the standalone Procurement page.
    if (isCoo) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "procurement");
      router.replace(`/approvals?${params.toString()}`);
      return;
    }
    if (!isFinanceHod) router.replace("/");
  }, [embedded, isCoo, isFinanceHod, ready, router, searchParams]);

  if (!ready || !actorUserId) return null;
  if (!embedded && isCoo) return null;
  if (!embedded && !isFinanceHod) return null;
  if (embedded && !isCoo) return null;

  const requests = procurementQuery.data ?? [];
  const busyId = updateProcurement.isPending
    ? updateProcurement.variables?.requestId
    : null;

  const panel = isCoo ? (
    <CooProcurementPanel
      requests={requests}
      loading={procurementQuery.isLoading}
      error={procurementQuery.isError}
      actorUserId={actorUserId}
      actorRole="COO"
      busyId={busyId}
      highlightedRequestId={focusRequestId}
      onApprove={async (requestId) => {
        await updateProcurement.mutateAsync({
          requestId,
          status: "APPROVED_BY_COO",
          actorUserId,
          actorRole: "COO",
        });
      }}
      onReject={async (requestId, reason) => {
        await updateProcurement.mutateAsync({
          requestId,
          status: "QUOTATIONS_ADDED",
          rejectionReason: reason,
          actorUserId,
          actorRole: "COO",
        });
      }}
    />
  ) : (
    <FinanceProcurementPanel
      requests={requests}
      loading={procurementQuery.isLoading}
      error={procurementQuery.isError}
      highlightedRequestId={focusRequestId}
    />
  );

  if (embedded) {
    return <div className="space-y-5">{panel}</div>;
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="Finance" title="Procurement">
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          View-only campus procurement and approval history.
        </p>
      </PageHeader>
      {panel}
    </div>
  );
}
