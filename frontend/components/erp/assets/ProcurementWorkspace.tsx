"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { CooProcurementPanel } from "@/components/erp/assets/CooProcurementPanel";
import { FinanceProcurementPanel } from "@/components/erp/assets/FinanceProcurementPanel";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useProcurement, useUpdateProcurement } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";

export function ProcurementWorkspace() {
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
    if (!ready) return;
    if (!isCoo && !isFinanceHod) router.replace("/");
  }, [isCoo, isFinanceHod, ready, router]);

  if (!ready || (!isCoo && !isFinanceHod) || !actorUserId) return null;

  const requests = procurementQuery.data ?? [];
  const busyId = updateProcurement.isPending
    ? updateProcurement.variables?.requestId
    : null;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={isCoo ? "Chief Operating Officer" : "Finance"}
        title="Procurement"
      >
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          {isCoo
            ? "Approve DI-verified quotations before Admin purchases."
            : "View-only campus procurement and approval history."}
        </p>
      </PageHeader>

      {isCoo ? (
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
      )}
    </div>
  );
}
