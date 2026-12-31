"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { AdminProcurementPanel } from "@/components/erp/assets/AdminProcurementPanel";
import { AssetProcurementPanel } from "@/components/erp/assets/AssetProcurementPanel";
import { CooProcurementPanel } from "@/components/erp/assets/CooProcurementPanel";
import { FinanceProcurementPanel } from "@/components/erp/assets/FinanceProcurementPanel";
import { ProcurementFormDialog } from "@/components/erp/assets/ProcurementFormDialog";
import { QuotationEditDialog } from "@/components/erp/assets/QuotationEditDialog";
import { QuotationFormDialog } from "@/components/erp/assets/QuotationFormDialog";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  useDeleteQuotation,
  useProcurement,
  useSelectQuotation,
  useUpdateProcurement,
  useVerifyProcurement,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import type { ProcurementRequest, Quotation } from "@/lib/assets";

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

  const updateProcurement = useUpdateProcurement();
  const selectQuote = useSelectQuotation();
  const verify = useVerifyProcurement();
  const removeQuotation = useDeleteQuotation();

  const focusRequestId = searchParams.get("request");
  useAutoReadNotifications(
    actorUserId,
    focusRequestId ? { procurementRequestId: focusRequestId } : null,
  );
  const procOpen = searchParams.get("new") === "1";
  const quoteId = searchParams.get("quote");
  const [editingQuote, setEditingQuote] = useState<{
    request: ProcurementRequest;
    quotation: Quotation;
  } | null>(null);

  const isCoo = view === "COO";
  const isDi = view === "DI";
  const isAdmin = view === "ADMIN_LOGISTICS";
  const isFinanceHod =
    view === "HOD" &&
    (actor.user?.department?.name ?? "").toLowerCase() === "finance";
  const isCfo = actor.user?.role === "CFO";
  const canViewFinanceProcurement = isFinanceHod || isCfo;

  const canLoadProcurement =
    ready &&
    Boolean(actorUserId) &&
    (embedded ? isCoo || isAdmin || isDi : canViewFinanceProcurement);

  // DI page is IT-only; Admin / COO / Finance see both categories.
  const procurementQuery = useProcurement(
    isDi ? { category: "IT" } : undefined,
    { enabled: canLoadProcurement },
  );
  const requests = procurementQuery.data ?? [];
  const quoting = useMemo(
    () => requests.find((request) => request.id === quoteId) ?? null,
    [quoteId, requests],
  );

  const busyId =
    verify.isPending
      ? verify.variables?.requestId
      : updateProcurement.isPending
        ? updateProcurement.variables?.requestId
        : removeQuotation.isPending
          ? removeQuotation.variables?.requestId
          : null;

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (embedded) next.set("tab", "procurement");
    const base = embedded ? "/approvals" : "/procurement";
    const qs = next.toString();
    router.push(qs ? `${base}?${qs}` : base);
  };

  useEffect(() => {
    if (!ready) return;
    if (embedded) {
      if (!isCoo && !isAdmin && !isDi) router.replace("/");
      return;
    }
    // DI / COO / Admin use the Approvals hub instead of the standalone page.
    if (isCoo || isAdmin || isDi) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "procurement");
      router.replace(`/approvals?${params.toString()}`);
      return;
    }
    // Wait until actor profile finishes loading so Finance HOD / CFO aren't bounced on reload.
    if (!actor.user) return;
    if (!canViewFinanceProcurement) router.replace("/");
  }, [actor.user, canViewFinanceProcurement, embedded, isAdmin, isCoo, isDi, ready, router, searchParams]);

  if (!ready || !actorUserId) return null;
  if (embedded && !isCoo && !isAdmin && !isDi) return null;
  if (!embedded && (isCoo || isAdmin || isDi)) return null;
  if (!embedded && !canViewFinanceProcurement) return null;

  let panel: ReactNode = null;

  if (isCoo) {
    panel = (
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
    );
  } else if (isDi) {
    panel = (
      <>
        <AssetProcurementPanel
          requests={requests}
          loading={procurementQuery.isLoading}
          error={procurementQuery.isError}
          actorUserId={actorUserId}
          actorRole="DI"
          busyId={busyId}
          highlightedRequestId={focusRequestId}
          onCreate={() => setParams({ new: "1" })}
          onSelect={(requestId, quotationId) =>
            selectQuote.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole: "DI",
            })
          }
          onVerify={async (requestId) => {
            await verify.mutateAsync({
              requestId,
              actorUserId,
              actorRole: "DI",
            });
          }}
          onReject={async (requestId, reason) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "REJECTED",
              rejectionReason: reason,
              actorUserId,
              actorRole: "DI",
            });
          }}
        />
        <ProcurementFormDialog
          open={procOpen}
          actorUserId={actorUserId}
          actorRole="DI"
          category="IT"
          onClose={() => setParams({ new: null })}
        />
      </>
    );
  } else if (isAdmin) {
    panel = (
      <>
        <AdminProcurementPanel
          requests={requests}
          loading={procurementQuery.isLoading}
          error={procurementQuery.isError}
          busyId={busyId}
          actorUserId={actorUserId}
          actorRole="ADMIN_LOGISTICS"
          highlightedRequestId={focusRequestId}
          onCreateNonIt={() => setParams({ new: "1" })}
          onAddQuote={(requestId) => setParams({ quote: requestId })}
          onEditQuote={(request, quotation) => setEditingQuote({ request, quotation })}
          onDeleteQuote={(requestId, quotationId) =>
            removeQuotation.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            })
          }
          onSelect={(requestId, quotationId) =>
            selectQuote.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            })
          }
          onSendToDi={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "SENT_TO_DI",
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            });
          }}
          onSendToCoo={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "PENDING_COO",
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            });
          }}
          onPurchase={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "PURCHASED",
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            });
          }}
          onHandOver={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "HANDED_OVER",
              actorUserId,
              actorRole: "ADMIN_LOGISTICS",
            });
          }}
        />
        <ProcurementFormDialog
          open={procOpen}
          actorUserId={actorUserId}
          actorRole="ADMIN_LOGISTICS"
          category="NON_IT"
          onClose={() => setParams({ new: null })}
        />
        <QuotationFormDialog
          open={Boolean(quoting)}
          actorUserId={actorUserId}
          request={quoting}
          onClose={() => setParams({ quote: null })}
        />
        <QuotationEditDialog
          open={Boolean(editingQuote)}
          actorUserId={actorUserId}
          request={editingQuote?.request ?? null}
          quotation={editingQuote?.quotation ?? null}
          onClose={() => setEditingQuote(null)}
        />
      </>
    );
  } else {
    panel = (
      <FinanceProcurementPanel
        requests={requests}
        loading={procurementQuery.isLoading}
        error={procurementQuery.isError}
        highlightedRequestId={focusRequestId}
      />
    );
  }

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
