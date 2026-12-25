"use client";

import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { AssetAssignmentsPanel } from "@/components/erp/assets/AssetAssignmentsPanel";
import { AssetDrawer } from "@/components/erp/assets/AssetDrawer";
import { AssetFormDialog } from "@/components/erp/assets/AssetFormDialog";
import { AssetRegister } from "@/components/erp/assets/AssetRegister";
import { AssetRepairsPanel } from "@/components/erp/assets/AssetRepairsPanel";
import { AssetsOverview } from "@/components/erp/assets/AssetsOverview";
import { AssetDocumentDialog } from "@/components/erp/assets/AssetDocumentDialog";
import { AssignAssetDialog } from "@/components/erp/assets/AssignAssetDialog";
import { ApplyScotSealDialog, type ApplyScotSealValues } from "@/components/erp/assets/ApplyScotSealDialog";
import { RepairFormDialog } from "@/components/erp/assets/RepairFormDialog";
import { SealSearchDialog } from "@/components/erp/assets/SealSearchDialog";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  useAssetAssignments,
  useAssetMovements,
  useAssetRepairs,
  useAssets,
  useUpdateRepair,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  assetScopePath,
  assetScopeRole,
  currentAssignee,
  type Asset,
  type AssetCategory,
  type AssetDocumentType,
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

  const rawTab = searchParams.get("tab");
  const tab = isTab(rawTab) ? rawTab : "overview";
  const selectedId = searchParams.get("asset");
  const addOpen = searchParams.get("add") === "1";
  const assignOpen = searchParams.get("assign") === "1";
  const repairOpen = searchParams.get("repair") === "1";
  const editId = searchParams.get("edit");
  const loanTemporary = searchParams.get("temp") === "1";
  const loanRepairId = searchParams.get("repairId");
  const loanUserId = searchParams.get("user");

  const [documentKind, setDocumentKind] = useState<AssetDocumentType | null>(null);
  const [documentUserId, setDocumentUserId] = useState<string | null>(null);
  const [sealSearchOpen, setSealSearchOpen] = useState(false);
  const [completeRepair, setCompleteRepair] = useState<RepairRecord | null>(null);

  const canAccess = ready && view === allowedView && rawTab !== "procurement";
  const assetsQuery = useAssets({ category: scope }, { enabled: canAccess });
  const assets = useMemo(() => assetsQuery.data ?? [], [assetsQuery.data]);
  const selected = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? null,
    [assets, selectedId],
  );
  const editing = useMemo(
    () => assets.find((asset) => asset.id === editId) ?? null,
    [assets, editId],
  );

  const assignmentsQuery = useAssetAssignments(
    { activeOnly: true, category: scope },
    { enabled: canAccess && (tab === "assignments" || Boolean(documentKind)) },
  );
  const repairsQuery = useAssetRepairs(undefined, {
    enabled:
      canAccess &&
      (tab === "repairs" || assignOpen || selected?.status === "UNDER_REPAIR"),
  });
  const movementsQuery = useAssetMovements(undefined, {
    enabled: canAccess && tab === "overview",
  });
  const updateRepair = useUpdateRepair();

  useEffect(() => {
    if (!ready) return;
    if (view !== allowedView) {
      router.replace("/");
      return;
    }
    // Legacy deep links: procurement left the Assets workspace → Approvals.
    if (rawTab === "procurement") {
      const request = searchParams.get("request");
      const quote = searchParams.get("quote");
      const createNew = searchParams.get("new");
      const params = new URLSearchParams({ tab: "procurement" });
      if (request) params.set("request", request);
      if (quote) params.set("quote", quote);
      if (createNew) params.set("new", createNew);
      router.replace(`/approvals?${params.toString()}`);
    }
  }, [allowedView, rawTab, ready, router, searchParams, view]);

  if (!ready || view !== allowedView) return null;
  if (rawTab === "procurement") return null;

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

  const openNewProcurement = () => {
    router.push("/approvals?tab=procurement&new=1");
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={isAdmin ? "Admin & Logistics" : "Digital Infrastructure"}
        title={isAdmin ? "Non-IT Assets" : "IT Assets"}
      >
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            {isAdmin
              ? "Campus furniture and facilities only. IT hardware stays on the DI Dashboard."
              : "Campus IT hardware only. Furniture and facilities stay on Admin & Logistics."}
          </p>
          <button
            type="button"
            onClick={openNewProcurement}
            className="btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="size-3.5" />
            New Procurement Request
          </button>
        </div>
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
