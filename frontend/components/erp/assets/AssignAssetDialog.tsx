"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { SearchableAssetSelect } from "@/components/erp/assets/SearchableAssetSelect";
import { SearchableDepartmentSelect } from "@/components/erp/assets/SearchableDepartmentSelect";
import { SearchableStaffSelect } from "@/components/erp/assets/SearchableStaffSelect";
import { useAssignAsset } from "@/hooks/use-assets";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import {
  ASSET_CONDITION_LABELS,
  ASSET_CONDITIONS,
  assetScopeRole,
  defaultHandoverCondition,
  type Asset,
  type AssetCategory,
  type AssetCondition,
  type RepairRecord,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

const conditionSelectClass =
  "h-8 min-w-[7.5rem] rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring dark:bg-card";

type AssignTarget = "employee" | "department";

export function AssignAssetDialog({
  open,
  actorUserId,
  assets,
  repairs,
  presetAssetId,
  presetRepairId,
  presetUserId,
  presetTemporary,
  scope,
  onClose,
}: {
  open: boolean;
  actorUserId: string;
  assets: Asset[];
  repairs: RepairRecord[];
  presetAssetId?: string | null;
  presetRepairId?: string | null;
  presetUserId?: string | null;
  presetTemporary?: boolean;
  scope: AssetCategory;
  onClose: () => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const actorRole = assetScopeRole(scope);
  const assign = useAssignAsset();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const [assetIds, setAssetIds] = useState<string[]>([]);
  const [conditions, setConditions] = useState<Record<string, AssetCondition>>({});
  const [target, setTarget] = useState<AssignTarget>("employee");
  const [userId, setUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [isTemporary, setIsTemporary] = useState(false);
  const [repairRecordId, setRepairRecordId] = useState("");
  const [notes, setNotes] = useState("");

  const available = useMemo(
    () => assets.filter((asset) => asset.status === "AVAILABLE"),
    [assets],
  );
  const selectedAssets = useMemo(
    () => available.filter((asset) => assetIds.includes(asset.id)),
    [available, assetIds],
  );
  const openRepairs = useMemo(
    () => repairs.filter((repair) => repair.status === "PENDING" || repair.status === "IN_PROGRESS"),
    [repairs],
  );
  const staff = usersQuery.data ?? [];
  const isLoanFlow = Boolean(presetTemporary || presetRepairId);

  useEffect(() => {
    if (!open) return;
    const preset =
      presetAssetId && available.some((asset) => asset.id === presetAssetId)
        ? [presetAssetId]
        : [];
    setAssetIds(preset);
    setConditions(() => {
      const next: Record<string, AssetCondition> = {};
      for (const id of preset) {
        const asset = available.find((row) => row.id === id);
        if (asset) next[id] = defaultHandoverCondition(asset);
      }
      return next;
    });
    setTarget("employee");
    setUserId(presetUserId ?? "");
    setDepartmentId("");
    setIsTemporary(Boolean(presetTemporary || presetRepairId));
    setRepairRecordId(presetRepairId ?? "");
    setNotes(
      presetTemporary || presetRepairId
        ? "Temporary replacement while the original asset is repaired."
        : "",
    );
  }, [available, open, presetAssetId, presetRepairId, presetTemporary, presetUserId]);

  useEffect(() => {
    if (!open) return;
    setConditions((current) => {
      const next: Record<string, AssetCondition> = {};
      for (const asset of selectedAssets) {
        next[asset.id] = current[asset.id] ?? defaultHandoverCondition(asset);
      }
      return next;
    });
  }, [open, selectedAssets]);

  useEffect(() => {
    if (target === "department") {
      setIsTemporary(false);
      setRepairRecordId("");
    }
  }, [target]);

  const submit = async () => {
    if (!assetIds.length) {
      toast.error(`Select at least one available ${noun} asset`);
      return;
    }
    if (target === "department") {
      if (!departmentId) {
        toast.error("Select a department");
        return;
      }
    } else if (!userId) {
      toast.error("Select a staff member");
      return;
    }
    try {
      await assign.mutateAsync({
        assetIds,
        ...(target === "department" ? { departmentId } : { userId }),
        isTemporary: target === "department" ? false : isTemporary,
        repairRecordId: target === "department" ? undefined : repairRecordId || undefined,
        conditionsByAssetId: Object.fromEntries(
          selectedAssets.map((asset) => [
            asset.id,
            conditions[asset.id] ?? defaultHandoverCondition(asset),
          ]),
        ),
        notes: notes.trim() || undefined,
        actorUserId,
        actorRole,
      });
      onClose();
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid place-items-end bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-labelledby="assign-asset-title"
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-center justify-between border-b px-6 py-4">
              <div>
                <h2 id="assign-asset-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {isLoanFlow ? "Loan temporary replacement" : `Assign ${noun} assets`}
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  {isLoanFlow
                    ? "Issue a spare to the same staff member while their asset is under repair. This loan is marked Temporary."
                    : `Select one or more available ${noun} assets and assign them to a staff member or department.`}
                </p>
              </div>
              <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <fieldset className="space-y-2">
                <legend className="text-xs font-medium">Assign to</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "employee", label: "Employee" },
                      { id: "department", label: "Department" },
                    ] as const
                  ).map((option) => (
                    <label
                      key={option.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                        target === option.id
                          ? "border-steel/40 bg-blue-50/80 text-slate-900 dark:border-primary/40 dark:bg-primary/10 dark:text-slate-100"
                          : "border-slate-200/80 bg-card text-slate-600 hover:bg-muted/50 dark:border-border dark:text-slate-300",
                      )}
                    >
                      <input
                        type="radio"
                        name="assign-target"
                        value={option.id}
                        checked={target === option.id}
                        onChange={() => setTarget(option.id)}
                        className="size-4 accent-[var(--steel,#224c94)]"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {target === "department" ? (
                <div className="block space-y-1.5">
                  <span className="text-xs font-medium">Department</span>
                  <SearchableDepartmentSelect
                    departments={departmentsQuery.data ?? []}
                    value={departmentId}
                    onChange={setDepartmentId}
                    loading={departmentsQuery.isLoading}
                    allowAll={false}
                    placeholder="Search department…"
                    className="h-10 min-w-0 w-full text-sm"
                  />
                </div>
              ) : (
                <div className="block space-y-1.5">
                  <span className="text-xs font-medium">Employee</span>
                  <SearchableStaffSelect
                    staff={staff}
                    value={userId}
                    onChange={setUserId}
                    loading={usersQuery.isLoading}
                    placeholder="Search staff by name, email, or ID…"
                  />
                </div>
              )}

              {target !== "department" && (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={isTemporary}
                      onChange={(event) => setIsTemporary(event.target.checked)}
                      className="size-4 rounded border-input"
                    />
                    Temporary assignment (repair replacement)
                  </label>
                  {isTemporary && (
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium">Linked repair (optional)</span>
                      <select value={repairRecordId} onChange={(event) => setRepairRecordId(event.target.value)} className={field}>
                        <option value="">None</option>
                        {openRepairs.map((repair) => (
                          <option key={repair.id} value={repair.id}>
                            {repair.asset?.assetCode ?? "Asset"} · {repair.faultDescription.slice(0, 48)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}

              <div className="block space-y-1.5">
                <span className="text-xs font-medium">Assets</span>
                <SearchableAssetSelect
                  multiple
                  assets={assets}
                  value={assetIds}
                  onChange={setAssetIds}
                  placeholder={`Search available ${noun} assets…`}
                  emptyText={`No available ${noun} assets found.`}
                />
              </div>

              {selectedAssets.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200/80 p-3 dark:border-border">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Condition at assign
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Never assigned before defaults to Excellent; previously assigned defaults to Good.
                  </p>
                  <div className="max-h-40 space-y-2 overflow-y-auto">
                    {selectedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex flex-col gap-2 rounded-lg bg-muted/30 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-slate-500">{asset.assetCode}</p>
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {asset.name}
                          </p>
                        </div>
                        <select
                          value={conditions[asset.id] ?? defaultHandoverCondition(asset)}
                          onChange={(event) =>
                            setConditions((current) => ({
                              ...current,
                              [asset.id]: event.target.value as AssetCondition,
                            }))
                          }
                          className={conditionSelectClass}
                          aria-label={`Condition for ${asset.assetCode}`}
                        >
                          {ASSET_CONDITIONS.map((value) => (
                            <option key={value} value={value}>
                              {ASSET_CONDITION_LABELS[value]}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Notes</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full rounded-lg border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-700 sm:flex-row sm:justify-end sm:gap-2 sm:px-5 sm:pb-3 [&>*]:h-11 [&>*]:w-full [&>*]:rounded-xl sm:[&>*]:h-9 sm:[&>*]:w-auto sm:[&>*]:rounded-lg">
              <button type="button" onClick={onClose} className="btn-outline h-9 rounded-lg px-4 text-sm cursor-pointer">
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={assign.isPending}
                onClick={() => submit()}
                className="btn-primary h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {assign.isPending
                  ? "Assigning…"
                  : assetIds.length > 1
                    ? `Assign ${assetIds.length} assets`
                    : "Assign"}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
