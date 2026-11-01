"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAssignAsset } from "@/hooks/use-assets";
import { useUsers } from "@/hooks/use-users";
import { assetScopeRole, type Asset, type AssetCategory, type RepairRecord } from "@/lib/assets";

const field =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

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
  const [assetId, setAssetId] = useState("");
  const [userId, setUserId] = useState("");
  const [isTemporary, setIsTemporary] = useState(false);
  const [repairRecordId, setRepairRecordId] = useState("");
  const [notes, setNotes] = useState("");

  const available = useMemo(
    () => assets.filter((asset) => asset.status === "AVAILABLE"),
    [assets],
  );
  const openRepairs = useMemo(
    () => repairs.filter((repair) => repair.status === "PENDING" || repair.status === "IN_PROGRESS"),
    [repairs],
  );
  const staff = useMemo(
    () =>
      (usersQuery.data ?? []).filter(
        (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
      ),
    [usersQuery.data],
  );

  useEffect(() => {
    if (!open) return;
    const preset = presetAssetId && available.some((asset) => asset.id === presetAssetId)
      ? presetAssetId
      : (available[0]?.id ?? "");
    setAssetId(preset);
    setUserId(presetUserId ?? "");
    setIsTemporary(Boolean(presetTemporary || presetRepairId));
    setRepairRecordId(presetRepairId ?? "");
    setNotes(
      presetTemporary || presetRepairId
        ? "Temporary replacement while the original asset is repaired."
        : "",
    );
  }, [available, open, presetAssetId, presetRepairId, presetTemporary, presetUserId]);

  const submit = async () => {
    if (!assetId) {
      toast.error(`Select an available ${noun} asset`);
      return;
    }
    if (!userId) {
      toast.error("Select a staff member");
      return;
    }
    try {
      await assign.mutateAsync({
        assetId,
        userId,
        isTemporary,
        repairRecordId: repairRecordId || undefined,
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
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-navy/40 p-4 backdrop-blur-sm dark:bg-black/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="assign-asset-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ scale: 0.95, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 id="assign-asset-title" className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {presetTemporary || presetRepairId ? "Loan temporary replacement" : `Assign ${noun} asset`}
                </h2>
                <p className="font-sans text-xs text-slate-500">
                  {presetTemporary || presetRepairId
                    ? "Issue a spare to the same staff member while their asset is under repair. This loan is marked Temporary."
                    : `Only available ${noun} stock can be issued. Mark temporary when this is a repair loan.`}
                </p>
              </div>
              <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Asset</span>
                <select value={assetId} onChange={(event) => setAssetId(event.target.value)} className={field}>
                  <option value="">Select available asset</option>
                  {available.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetCode} · {asset.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Assign to</span>
                <select value={userId} onChange={(event) => setUserId(event.target.value)} className={field}>
                  <option value="">Select staff</option>
                  {staff.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.fullName}
                      {user.employeeId ? ` · ${user.employeeId}` : ""}
                      {user.department?.name ? ` · ${user.department.name}` : ""}
                    </option>
                  ))}
                </select>
              </label>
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
            <div className="flex justify-end gap-2 border-t bg-muted/40 px-6 py-4">
              <button type="button" onClick={onClose} className="h-9 rounded-lg border bg-card px-4 text-sm hover:bg-muted">
                Cancel
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={assign.isPending}
                onClick={() => void submit()}
                className="h-9 rounded-lg bg-steel px-4 text-sm font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              >
                {assign.isPending ? "Assigning…" : "Assign"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
