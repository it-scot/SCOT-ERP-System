"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { SearchableStaffSelect } from "@/components/erp/assets/SearchableStaffSelect";
import {
  useConfirmAssetDocument,
  useCreateAssetDocument,
} from "@/hooks/use-assets";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { downloadAssetDocumentPdf } from "@/lib/asset-document-pdf";
import {
  ASSET_CONDITION_LABELS,
  assetScopeRole,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
  type AssetDocument,
  type AssetDocumentType,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const KIND_META: Record<
  AssetDocumentType,
  { title: string; blurb: string; confirmLabel: string; generateHint: string }
> = {
  HANDOVER: {
    title: "Asset handover",
    blurb: "Select an employee and available assets, generate the PDF, then mark as issued.",
    confirmLabel: "Mark as issued",
    generateHint: "HR is notified when the PDF is generated.",
  },
  RETURN: {
    title: "Record return",
    blurb: "Select assets to return, generate the return PDF, then click OK to confirm in the system.",
    confirmLabel: "OK — confirm return",
    generateHint: "Assets stay assigned until you confirm with OK.",
  },
  CLEARANCE: {
    title: "Asset clearance",
    blurb: "Select assets for clearance, generate the PDF, then confirm to return them to stock.",
    confirmLabel: "Confirm clearance",
    generateHint: "HR is notified after clearance is confirmed.",
  },
};

export function AssetDocumentDialog({
  open,
  kind,
  scope,
  actorUserId,
  assets,
  assignments,
  presetUserId,
  onClose,
}: {
  open: boolean;
  kind: AssetDocumentType;
  scope: AssetCategory;
  actorUserId: string;
  assets: Asset[];
  assignments: AssetAssignment[];
  presetUserId?: string | null;
  onClose: () => void;
}) {
  const meta = KIND_META[kind];
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const actorRole = assetScopeRole(scope);
  const usersQuery = useUsers();
  const settingsQuery = useSettings();
  const createDocument = useCreateAssetDocument();
  const confirmDocument = useConfirmAssetDocument();

  const [userId, setUserId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState<AssetDocument | null>(null);
  const [pdfReady, setPdfReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const staff = usersQuery.data ?? [];

  const selectable = useMemo(() => {
    if (kind === "HANDOVER") {
      return assets
        .filter((asset) => asset.status === "AVAILABLE")
        .map((asset) => ({
          key: asset.id,
          assetId: asset.id,
          assignmentId: null as string | null,
          asset,
        }));
    }
    if (!userId) return [];
    return assignments
      .filter(
        (row) =>
          !row.returnedAt &&
          row.userId === userId &&
          (row.asset?.category ?? assets.find((a) => a.id === row.assetId)?.category) === scope,
      )
      .map((row) => {
        const asset = assets.find((item) => item.id === row.assetId);
        return {
          key: row.id,
          assetId: row.assetId,
          assignmentId: row.id,
          asset:
            asset ??
            ({
              id: row.assetId,
              assetCode: row.asset?.assetCode ?? "—",
              name: row.asset?.name ?? "Asset",
              serialNumber: "—",
              condition: "GOOD",
              status: row.asset?.status ?? "ASSIGNED",
              category: scope,
              type: "",
              brand: "",
              model: "",
              specifications: null,
              purchaseDate: "",
              notes: null,
              managedBy: scope === "IT" ? "DI" : "ADMIN",
              currentDepartmentId: null,
              currentDepartment: null,
              createdAt: "",
              updatedAt: "",
              assignments: [],
              _count: { assignments: 0, repairs: 0 },
            } satisfies Asset),
        };
      });
  }, [assignments, assets, kind, scope, userId]);

  useEffect(() => {
    if (!open) return;
    setUserId(presetUserId ?? "");
    setNotes("");
    setDraft(null);
    setPdfReady(false);
  }, [open, presetUserId, kind]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(selectable.map((row) => row.key));
    setDraft(null);
    setPdfReady(false);
  }, [open, selectable, userId]);

  const selectedRows = selectable.filter((row) => selectedIds.includes(row.key));

  const toggle = (key: string) => {
    setSelectedIds((current) =>
      current.includes(key) ? current.filter((id) => id !== key) : [...current, key],
    );
    setDraft(null);
    setPdfReady(false);
  };

  const toggleAll = () => {
    setSelectedIds((current) =>
      current.length === selectable.length ? [] : selectable.map((row) => row.key),
    );
    setDraft(null);
    setPdfReady(false);
  };

  const generatePdf = async () => {
    if (!userId) {
      toast.error("Select an employee");
      return;
    }
    if (!selectedRows.length) {
      toast.error("Select at least one asset");
      return;
    }
    setBusy(true);
    try {
      const document = await createDocument.mutateAsync({
        type: kind,
        category: scope,
        employeeUserId: userId,
        assetIds: selectedRows.map((row) => row.assetId),
        assignmentIds:
          kind === "HANDOVER"
            ? undefined
            : selectedRows.map((row) => row.assignmentId!).filter(Boolean),
        notes: notes.trim() || undefined,
        actorUserId,
        actorRole,
      });
      setDraft(document);
      const pdfAssets = (document.assets ?? selectedRows.map((row) => row.asset)).map((asset) => ({
        assetCode: asset.assetCode,
        name: asset.name,
        serialNumber: asset.serialNumber,
        condition: asset.condition,
      }));
      try {
        await downloadAssetDocumentPdf({
          kind,
          documentNo: document.documentNo,
          logoUrl: settingsQuery.data?.campusLogoUrl,
          employee: {
            fullName: document.employee.fullName,
            employeeId: document.employee.employeeId,
            email: document.employee.email,
            departmentName: document.employee.department?.name,
          },
          issuedByName: document.issuedBy.fullName,
          assets: pdfAssets,
          notes: document.notes,
          categoryLabel: noun,
        });
        toast.success("PDF downloaded");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "PDF download failed");
      }
      setPdfReady(true);
    } catch {
      // toast from mutation
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!draft) {
      toast.error("Generate the PDF first");
      return;
    }
    setBusy(true);
    try {
      await confirmDocument.mutateAsync({
        id: draft.id,
        actorUserId,
        actorRole,
      });
      onClose();
    } catch {
      // toast handled
    } finally {
      setBusy(false);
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
        >
          <motion.div
            role="dialog"
            aria-labelledby="asset-document-title"
            initial={{ scale: 0.95, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-2xl dark:border-border"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-border">
              <div>
                <h2
                  id="asset-document-title"
                  className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {meta.title}
                </h2>
                <p className="mt-1 font-sans text-xs text-slate-500">{meta.blurb}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-5">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Employee
                </span>
                <SearchableStaffSelect
                  staff={staff}
                  value={userId}
                  onChange={setUserId}
                  loading={usersQuery.isLoading}
                  disabled={Boolean(draft)}
                  placeholder="Search employee…"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {kind === "HANDOVER" ? `Available ${noun} assets` : `Assigned ${noun} assets`}
                  </span>
                  <button
                    type="button"
                    onClick={toggleAll}
                    disabled={!selectable.length || Boolean(draft)}
                    className="text-xs font-medium text-steel hover:underline disabled:opacity-50"
                  >
                    {selectedIds.length === selectable.length ? "Unselect all" : "Select all"}
                  </button>
                </div>
                {!userId && kind !== "HANDOVER" ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-border">
                    Select an employee to load their assets
                  </p>
                ) : selectable.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-border">
                    {kind === "HANDOVER"
                      ? `No available ${noun} assets in stock`
                      : `No active ${noun} assignments for this employee`}
                  </p>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200/80 p-2 dark:border-border">
                    {selectable.map((row) => {
                      const checked = selectedIds.includes(row.key);
                      return (
                        <label
                          key={row.key}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2 hover:bg-muted/60",
                            checked && "bg-muted/40",
                            draft && "pointer-events-none opacity-70",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(row.key)}
                            disabled={Boolean(draft)}
                            className="mt-1 size-4 rounded border-input"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-[11px] text-slate-500">
                              {row.asset.assetCode}
                            </span>
                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                              {row.asset.name}
                            </span>
                            <span className="block text-xs text-slate-500">
                              {row.asset.serialNumber} ·{" "}
                              {ASSET_CONDITION_LABELS[row.asset.condition]}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium" htmlFor="doc-notes">
                  Notes (optional)
                </label>
                <textarea
                  id="doc-notes"
                  value={notes}
                  disabled={Boolean(draft)}
                  onChange={(event) => {
                    setNotes(event.target.value);
                    setDraft(null);
                    setPdfReady(false);
                  }}
                  rows={2}
                  className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                />
              </div>

              {draft && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Document <span className="font-mono font-semibold">{draft.documentNo}</span> ready.
                  {pdfReady ? " PDF downloaded." : ""} {meta.generateHint}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 px-5 py-4 dark:border-border">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium hover:bg-muted dark:border-border"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !selectedRows.length || !userId || Boolean(draft && pdfReady)}
                onClick={() => void generatePdf()}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium hover:bg-muted disabled:opacity-50 dark:border-border"
              >
                <FileText className="size-3.5" />
                {busy && !draft ? "Generating…" : draft ? "PDF generated" : "Generate PDF"}
              </button>
              <button
                type="button"
                disabled={busy || !draft || !pdfReady}
                onClick={() => void confirm()}
                className="h-9 rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
              >
                {busy && draft ? "Confirming…" : meta.confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
