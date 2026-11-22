"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { AdminProcurementPanel } from "@/components/erp/assets/AdminProcurementPanel";
import { AssetAssignmentsPanel } from "@/components/erp/assets/AssetAssignmentsPanel";
import { AssetDrawer } from "@/components/erp/assets/AssetDrawer";
import { AssetFormDialog } from "@/components/erp/assets/AssetFormDialog";
import { AssetProcurementPanel } from "@/components/erp/assets/AssetProcurementPanel";
import { AssetRegister } from "@/components/erp/assets/AssetRegister";
import { AssetRepairsPanel } from "@/components/erp/assets/AssetRepairsPanel";
import { AssetsOverview } from "@/components/erp/assets/AssetsOverview";
import { AssetDocumentDialog } from "@/components/erp/assets/AssetDocumentDialog";
import { AssignAssetDialog } from "@/components/erp/assets/AssignAssetDialog";
import { ProcurementFormDialog } from "@/components/erp/assets/ProcurementFormDialog";
import { QuotationEditDialog } from "@/components/erp/assets/QuotationEditDialog";
import { QuotationFormDialog } from "@/components/erp/assets/QuotationFormDialog";
import { ApplyScotSealDialog, type ApplyScotSealValues } from "@/components/erp/assets/ApplyScotSealDialog";
import { RepairFormDialog } from "@/components/erp/assets/RepairFormDialog";
import { SealSearchDialog } from "@/components/erp/assets/SealSearchDialog";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  useAssetAssignments,
  useAssetMovements,
  useAssetRepairs,
  useAssets,
  useDeleteQuotation,
  useProcurement,
  useSelectQuotation,
  useUpdateProcurement,
  useUpdateRepair,
  useVerifyProcurement,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  assetScopePath,
  assetScopeRole,
  currentAssignee,
  type Asset,
  type AssetCategory,
  type AssetDocumentType,
  type ProcurementRequest,
  type Quotation,
  type RepairRecord,
  type RepairStatus,
} from "@/lib/assets";
import type { DashboardView } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "register", label: "Assets" },
  { id: "assignments", label: "Assign / Return" },
  { id: "repairs", label: "Repairs" },
  { id: "procurement", label: "Procurement" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function AssetsWorkspace({ scope }: { scope: AssetCategory }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const allowedView: DashboardView = scope === "IT" ? "DI" : "ADMIN_LOGISTICS";
  const actorRole = assetScopeRole(scope);
  const basePath = assetScopePath(scope);
  const isAdmin = scope === "NON_IT";

  const tab = isTab(searchParams.get("tab")) ? searchParams.get("tab")! : "overview";
  const selectedId = searchParams.get("asset");
  const addOpen = searchParams.get("add") === "1";
  const assignOpen = searchParams.get("assign") === "1";
  const repairOpen = searchParams.get("repair") === "1";
  const procOpen = searchParams.get("new") === "1";
  const editId = searchParams.get("edit");
  const quoteId = searchParams.get("quote");
  const focusRequestId = searchParams.get("request");
  const loanTemporary = searchParams.get("temp") === "1";
  const loanRepairId = searchParams.get("repairId");
  const loanUserId = searchParams.get("user");

  const assetsQuery = useAssets({ category: scope });
  const assignmentsQuery = useAssetAssignments({ activeOnly: true });
  const repairsQuery = useAssetRepairs();
  const movementsQuery = useAssetMovements();
  const procurementQuery = useProcurement();
  const updateRepair = useUpdateRepair();
  const selectQuote = useSelectQuotation();
  const verify = useVerifyProcurement();
  const updateProcurement = useUpdateProcurement();
  const removeQuotation = useDeleteQuotation();
  const [editingQuote, setEditingQuote] = useState<{
    request: ProcurementRequest;
    quotation: Quotation;
  } | null>(null);
  const [documentKind, setDocumentKind] = useState<AssetDocumentType | null>(null);
  const [documentUserId, setDocumentUserId] = useState<string | null>(null);
  const [sealSearchOpen, setSealSearchOpen] = useState(false);
  const [completeRepair, setCompleteRepair] = useState<RepairRecord | null>(null);

  const assets = assetsQuery.data ?? [];
  const requests = procurementQuery.data ?? [];
  const selected = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? null,
    [assets, selectedId],
  );
  const editing = useMemo(
    () => assets.find((asset) => asset.id === editId) ?? null,
    [assets, editId],
  );
  const quoting = useMemo(
    () => requests.find((request) => request.id === quoteId) ?? null,
    [quoteId, requests],
  );

  const procurementBusyId =
    verify.isPending
      ? verify.variables?.requestId
      : updateProcurement.isPending
        ? updateProcurement.variables?.requestId
        : removeQuotation.isPending
          ? removeQuotation.variables?.requestId
          : null;

  useEffect(() => {
    if (!ready) return;
    if (view !== allowedView) router.replace("/");
  }, [allowedView, ready, router, view]);

  if (!ready || view !== allowedView) return null;

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    router.push(query ? `${basePath}?${query}` : basePath);
  };

  const openTab = (id: TabId) => setParams({ tab: id === "overview" ? null : id });
  const openAsset = (asset: Asset | string) =>
    setParams({ asset: typeof asset === "string" ? asset : asset.id });
  const closeAsset = () => setParams({ asset: null });

  const handleLoanReplacement = (repair: RepairRecord) => {
    const broken = assets.find((asset) => asset.id === repair.assetId);
    const holder = broken ? currentAssignee(broken) : null;
    setParams({
      assign: "1",
      temp: "1",
      repairId: repair.id,
      user: holder?.userId ?? null,
    });
  };

  const handleRepairStatus = (repair: RepairRecord, status: RepairStatus) => {
    if (!actorUserId) return;
    if (status === "COMPLETED") {
      setCompleteRepair(repair);
      return;
    }
    updateRepair.mutate({
      id: repair.id,
      status,
      actorUserId,
      actorRole,
    });
  };

  const finalizeRepair = (seal?: ApplyScotSealValues) => {
    if (!actorUserId || !completeRepair) return;
    updateRepair.mutate(
      {
        id: completeRepair.id,
        status: "COMPLETED",
        actorUserId,
        actorRole,
        ...(seal
          ? {
              sealNumber: seal.sealNumber,
              sealAppliedDate: seal.sealAppliedDate,
              ...(seal.sealValidUntil ? { sealValidUntil: seal.sealValidUntil } : {}),
              sealNotes: seal.sealNotes,
            }
          : {}),
      },
      {
        onSuccess: () => setCompleteRepair(null),
      },
    );
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={isAdmin ? "Admin & Logistics" : "Digital Infrastructure"}
        title={isAdmin ? "Non-IT Assets" : "IT Assets"}
      >
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          {isAdmin
            ? "Campus furniture and facilities only. IT hardware stays on the DI Dashboard."
            : "Campus IT hardware only. Furniture and facilities stay on Admin & Logistics."}
        </p>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-1 rounded-xl bg-muted p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openTab(item.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              tab === item.id
                ? "bg-card text-slate-900 shadow-sm dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <AssetsOverview
          assets={assets}
          movements={movementsQuery.data ?? []}
          loading={assetsQuery.isLoading || movementsQuery.isLoading}
          scope={scope}
          onAdd={() => setParams({ tab: "register", add: "1" })}
          onAssign={() => setParams({ tab: "assignments", assign: "1" })}
          onRepair={() => setParams({ tab: "repairs", repair: "1" })}
          onOpenAsset={openAsset}
        />
      )}
      {tab === "register" && (
        <AssetRegister
          assets={assets}
          loading={assetsQuery.isLoading}
          error={assetsQuery.isError}
          scope={scope}
          actorUserId={actorUserId!}
          onOpen={openAsset}
          onAdd={() => setParams({ add: "1" })}
          onSealSearch={() => setSealSearchOpen(true)}
        />
      )}
      {tab === "assignments" && (
        <AssetAssignmentsPanel
          assignments={assignmentsQuery.data ?? []}
          assets={assets}
          loading={assignmentsQuery.isLoading}
          error={assignmentsQuery.isError}
          scope={scope}
          onOpen={openAsset}
          onAssign={() => setParams({ assign: "1" })}
          onHandover={(userId) => {
            setDocumentUserId(userId);
            setDocumentKind("HANDOVER");
          }}
          onReturnEmployee={(userId) => {
            setDocumentUserId(userId);
            setDocumentKind("RETURN");
          }}
          onClearance={(userId) => {
            setDocumentUserId(userId);
            setDocumentKind("CLEARANCE");
          }}
        />
      )}
      {tab === "repairs" && (
        <AssetRepairsPanel
          repairs={repairsQuery.data ?? []}
          assets={assets}
          loading={repairsQuery.isLoading}
          error={repairsQuery.isError}
          updatingId={updateRepair.isPending ? updateRepair.variables?.id : null}
          scope={scope}
          onOpen={openAsset}
          onCreate={() => setParams({ repair: "1" })}
          onStatus={handleRepairStatus}
          onLoanReplacement={handleLoanReplacement}
        />
      )}
      {tab === "procurement" && actorUserId && !isAdmin && (
        <AssetProcurementPanel
          requests={requests}
          loading={procurementQuery.isLoading}
          error={procurementQuery.isError}
          actorUserId={actorUserId}
          actorRole={actorRole}
          busyId={procurementBusyId}
          highlightedRequestId={focusRequestId}
          onCreate={() => setParams({ new: "1" })}
          onSelect={(requestId, quotationId) =>
            selectQuote.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole,
            })
          }
          onVerify={async (requestId) => {
            await verify.mutateAsync({
              requestId,
              actorUserId,
              actorRole,
            });
          }}
          onReject={async (requestId, reason) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "REJECTED",
              rejectionReason: reason,
              actorUserId,
              actorRole,
            });
          }}
        />
      )}
      {tab === "procurement" && actorUserId && isAdmin && (
        <AdminProcurementPanel
          requests={requests}
          loading={procurementQuery.isLoading}
          error={procurementQuery.isError}
          busyId={procurementBusyId}
          actorUserId={actorUserId}
          actorRole={actorRole}
          highlightedRequestId={focusRequestId}
          onAddQuote={(requestId) => setParams({ quote: requestId })}
          onEditQuote={(request, quotation) => setEditingQuote({ request, quotation })}
          onDeleteQuote={(requestId, quotationId) =>
            removeQuotation.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole,
            })
          }
          onSelect={(requestId, quotationId) =>
            selectQuote.mutate({
              requestId,
              quotationId,
              actorUserId,
              actorRole,
            })
          }
          onSendToDi={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "SENT_TO_DI",
              actorUserId,
              actorRole,
            });
          }}
          onPurchase={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "PURCHASED",
              actorUserId,
              actorRole,
            });
          }}
          onHandOver={async (requestId) => {
            await updateProcurement.mutateAsync({
              requestId,
              status: "HANDED_OVER",
              actorUserId,
              actorRole,
            });
          }}
        />
      )}

      <SealSearchDialog
        open={sealSearchOpen}
        onClose={() => setSealSearchOpen(false)}
        onOpenAsset={(assetId) => {
          setSealSearchOpen(false);
          openAsset(assetId);
        }}
      />
      <ApplyScotSealDialog
        open={Boolean(completeRepair)}
        repair={completeRepair}
        confirming={updateRepair.isPending}
        onClose={() => setCompleteRepair(null)}
        onSkip={() => finalizeRepair()}
        onApply={(values) => finalizeRepair(values)}
      />

      {actorUserId && (
        <>
          <AssetFormDialog
            open={addOpen || Boolean(editing)}
            actorUserId={actorUserId}
            asset={editing}
            scope={scope}
            onClose={() => setParams({ add: null, edit: null })}
          />
          <AssignAssetDialog
            open={assignOpen}
            actorUserId={actorUserId}
            assets={assets}
            repairs={repairsQuery.data ?? []}
            presetAssetId={selectedId}
            presetRepairId={loanRepairId}
            presetUserId={loanUserId}
            presetTemporary={loanTemporary}
            scope={scope}
            onClose={() => setParams({ assign: null, temp: null, repairId: null, user: null })}
          />
          <AssetDocumentDialog
            open={Boolean(documentKind)}
            kind={documentKind ?? "HANDOVER"}
            scope={scope}
            actorUserId={actorUserId}
            assets={assets}
            assignments={assignmentsQuery.data ?? []}
            presetUserId={documentUserId}
            onClose={() => {
              setDocumentKind(null);
              setDocumentUserId(null);
            }}
          />
          <RepairFormDialog
            open={repairOpen}
            actorUserId={actorUserId}
            assets={assets}
            presetAssetId={selectedId}
            scope={scope}
            onClose={() => setParams({ repair: null })}
          />
          {!isAdmin && (
            <ProcurementFormDialog
              open={procOpen}
              actorUserId={actorUserId}
              onClose={() => setParams({ new: null })}
            />
          )}
          {isAdmin && (
            <>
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
          )}
        </>
      )}

      <AssetDrawer
        asset={selected}
        onClose={closeAsset}
        onEdit={() => selected && setParams({ edit: selected.id })}
        onAssign={() => selected && setParams({ assign: "1", asset: selected.id })}
        onRepair={() => selected && setParams({ repair: "1", asset: selected.id })}
        onLoanReplacement={
          selected?.status === "UNDER_REPAIR"
            ? () => {
                if (!selected) return;
                const openRepair = (repairsQuery.data ?? []).find(
                  (repair) =>
                    repair.assetId === selected.id &&
                    (repair.status === "PENDING" || repair.status === "IN_PROGRESS"),
                );
                if (openRepair) handleLoanReplacement(openRepair);
                else setParams({ assign: "1", temp: "1", asset: selected.id });
              }
            : undefined
        }
      />
    </div>
  );
}
