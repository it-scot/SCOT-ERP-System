"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ProcurementConfirmDialog } from "@/components/erp/assets/ProcurementConfirmDialog";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  useAssetTypes,
  useCreateAssetType,
  useDeleteAssetType,
  useUpdateAssetType,
} from "@/hooks/use-assets";
import { assetScopeRole, type AssetCategory, type AssetTypeOption } from "@/lib/assets";
import { cn } from "@/lib/utils";

const field =
  "h-9 w-full rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

export function ManageAssetTypesDialog({
  open,
  scope,
  actorUserId,
  onClose,
}: {
  open: boolean;
  scope: AssetCategory;
  actorUserId: string;
  onClose: () => void;
}) {
  const actorRole = assetScopeRole(scope);
  const typesQuery = useAssetTypes(scope, { enabled: open, includeInactive: true });
  const createType = useCreateAssetType();
  const updateType = useUpdateAssetType(scope);
  const deleteType = useDeleteAssetType();

  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [editing, setEditing] = useState<AssetTypeOption | null>(null);
  const [editName, setEditName] = useState("");
  const [editShort, setEditShort] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AssetTypeOption | null>(null);

  const rows = useMemo(() => {
    const list = typesQuery.data?.types ?? [];
    return list.filter((row) => row.source !== "other");
  }, [typesQuery.data?.types]);

  const resetCreate = () => {
    setName("");
    setShortCode("");
  };

  const submitCreate = async () => {
    if (!name.trim()) {
      toast.error("Enter a type name");
      return;
    }
    try {
      await createType.mutateAsync({
        category: scope,
        name: name.trim(),
        shortCode: shortCode.trim() || undefined,
        actorUserId,
        actorRole,
      });
      resetCreate();
    } catch {
      // toast handled
    }
  };

  const startEdit = (row: AssetTypeOption) => {
    if (row.source !== "custom" || !row.id) return;
    setEditing(row);
    setEditName(row.name);
    setEditShort(row.shortCode ?? "");
  };

  const submitEdit = async () => {
    if (!editing?.id) return;
    if (!editName.trim()) {
      toast.error("Enter a type name");
      return;
    }
    try {
      await updateType.mutateAsync({
        id: editing.id,
        name: editName.trim(),
        shortCode: editShort.trim() || undefined,
        actorUserId,
        actorRole,
      });
      setEditing(null);
    } catch {
      // toast handled
    }
  };

  const toggleActive = async (row: AssetTypeOption) => {
    if (!row.id || row.source !== "custom") return;
    try {
      await updateType.mutateAsync({
        id: row.id,
        isActive: !row.isActive,
        actorUserId,
        actorRole,
      });
    } catch {
      // toast handled
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    try {
      await deleteType.mutateAsync({
        id: deleteTarget.id,
        category: scope,
        actorUserId,
        actorRole,
      });
      setDeleteTarget(null);
    } catch {
      // toast handled — keep dialog open so they can read the message
    }
  };

  const noun = scope === "IT" ? "IT" : "Non-IT";

  return (
    <>
      <ModalPortal>
        <AnimatePresence>
          {open && (
            <motion.div
              className="fixed inset-0 z-[100] grid items-end justify-items-center bg-navy/50 p-0 backdrop-blur-sm sm:place-items-center sm:p-4 dark:bg-black/70"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-labelledby="manage-types-title"
              onClick={(event) => event.stopPropagation()}
              initial={{ scale: 0.98, y: 28, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.98, y: 16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
            >
            <MobileSheetHandle />
              <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0 flex-1">
                  <h2
                    id="manage-types-title"
                    className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    Manage {noun} types
                  </h2>
                  <p className="font-sans text-xs text-slate-500">
                    Built-in types stay fixed. Custom types can be edited, disabled, or deleted when unused.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/20">
                  <p className="mb-2 font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Add custom type
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Type name"
                      className={cn(field, "sm:flex-1")}
                    />
                    <input
                      value={shortCode}
                      onChange={(event) => setShortCode(event.target.value.toUpperCase())}
                      placeholder="Short (auto)"
                      maxLength={4}
                      className={cn(field, "sm:w-28 font-mono")}
                    />
                    <WriteButton
                      type="button"
                      pending={createType.isPending}
                      onClick={() => submitCreate()}
                      className="btn-primary inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      {createType.isPending ? "Adding…" : "Add"}
                    </WriteButton>
                  </div>
                </div>

                {typesQuery.isLoading ? (
                  <div className="space-y-2">
                    <div className="h-12 animate-pulse rounded-xl bg-muted" />
                    <div className="h-12 animate-pulse rounded-xl bg-muted" />
                  </div>
                ) : typesQuery.isError ? (
                  <p className="font-sans text-xs text-rose-600 dark:text-rose-400">Could not load types.</p>
                ) : (
                  <ul className="space-y-2">
                    {rows.map((row) => {
                      const isCustom = row.source === "custom";
                      const isEditing = editing?.id === row.id;
                      return (
                        <li
                          key={`${row.source}-${row.id ?? row.name}`}
                          className="rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2.5 dark:border-border dark:bg-card/90"
                        >
                          {isEditing ? (
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                              <input
                                value={editName}
                                onChange={(event) => setEditName(event.target.value)}
                                className={cn(field, "sm:flex-1")}
                              />
                              <input
                                value={editShort}
                                onChange={(event) => setEditShort(event.target.value.toUpperCase())}
                                maxLength={4}
                                className={cn(field, "sm:w-24 font-mono")}
                              />
                              <div className="flex gap-2">
                                <WriteButton
                                  type="button"
                                  pending={updateType.isPending}
                                  onClick={() => submitEdit()}
                                  className="btn-primary h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-60 cursor-pointer"
                                >
                                  Save
                                </WriteButton>
                                <button
                                  type="button"
                                  onClick={() => setEditing(null)}
                                  className="btn-outline h-9 rounded-lg px-3 text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                                    {row.name}
                                  </p>
                                  {row.shortCode && (
                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-border dark:bg-muted dark:text-slate-300">
                                      {row.shortCode}
                                    </span>
                                  )}
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                      row.source === "builtin"
                                        ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                                        : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
                                    )}
                                  >
                                    {row.source === "builtin" ? "Built-in" : "Custom"}
                                  </span>
                                  {!row.isActive && (
                                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-border dark:bg-muted dark:text-slate-400">
                                      Disabled
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                                  {row.assetCount} asset{row.assetCount === 1 ? "" : "s"}
                                </p>
                              </div>
                              {isCustom && row.id && (
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(row)}
                                    className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] cursor-pointer"
                                  >
                                    <Pencil className="size-3" /> Edit
                                  </button>
                                  <WriteButton
                                    type="button"
                                    pending={updateType.isPending}
                                    onClick={() => toggleActive(row)}
                                    className="btn-outline h-8 rounded-lg px-2 text-[11px] disabled:opacity-60 cursor-pointer"
                                  >
                                    {row.isActive ? "Disable" : "Enable"}
                                  </WriteButton>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(row)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 px-2 text-[11px] text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="size-3" /> Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </ModalPortal>

      <ProcurementConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete custom type?"
        description={
          deleteTarget && deleteTarget.assetCount > 0
            ? `Cannot delete this type. ${deleteTarget.assetCount} asset${deleteTarget.assetCount === 1 ? " is" : "s are"} using it.`
            : `Remove “${deleteTarget?.name ?? "this type"}” from the ${noun} type list? This cannot be undone.`
        }
        confirmLabel={deleteTarget && deleteTarget.assetCount > 0 ? "Got it" : "Delete"}
        tone={deleteTarget && deleteTarget.assetCount > 0 ? "default" : "danger"}
        confirming={deleteType.isPending}
        onConfirm={() => {
          if (deleteTarget && deleteTarget.assetCount > 0) {
            setDeleteTarget(null);
            return;
          }
          void confirmDelete();
        }}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
      />
    </>
  );
}
