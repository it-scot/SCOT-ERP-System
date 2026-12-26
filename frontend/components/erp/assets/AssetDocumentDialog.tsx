"use client";

import { AnimatePresence, motion } from "framer-motion";
import { MobileSheetHandle } from "@/components/erp/MobileSheetHandle";
import { ModalPortal } from "@/components/erp/ModalPortal";
import { FileText, Ticket, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { SearchableStaffSelect } from "@/components/erp/assets/SearchableStaffSelect";
import { SearchableTicketSelect } from "@/components/erp/assets/SearchableTicketSelect";
import {
  useConfirmAssetDocument,
  useCreateAssetDocument,
} from "@/hooks/use-assets";
import { useSettings } from "@/hooks/use-settings";
import { useTickets } from "@/hooks/use-tickets";
import { useUsers } from "@/hooks/use-users";
import { downloadAssetDocumentPdf } from "@/lib/asset-document-pdf";
import {
  ASSET_CONDITION_LABELS,
  ASSET_CONDITIONS,
  assetScopeRole,
  defaultHandoverCondition,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
  type AssetCondition,
  type AssetDocument,
  type AssetDocumentType,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const KIND_META: Record<
  AssetDocumentType,
  { title: string; blurb: string; confirmLabel: string; generateHint: string }
> = {
  HANDOVER: {
    title: "Asset handover",
    blurb: "Select an employee and available assets, set condition, generate the PDF, then mark as issued.",
    confirmLabel: "Mark as issued",
    generateHint: "HR is notified when the PDF is generated.",
  },
  RETURN: {
    title: "Record return",
    blurb: "Select assets to return, set condition for each, generate the return PDF, then click OK to confirm.",
    confirmLabel: "OK — confirm return",
    generateHint: "Assets stay assigned until you confirm with OK.",
  },
  CLEARANCE: {
    title: "Asset clearance",
    blurb: "Select assets for clearance, mark any damage, generate the PDF, then confirm to return them to stock.",
    confirmLabel: "Confirm clearance",
    generateHint: "HR is notified after clearance is confirmed (including any damaged assets).",
  },
};

const conditionSelectClass =
  "h-8 min-w-[7.5rem] rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 dark:bg-card";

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
  const ticketsQuery = useTickets(
    open && scope === "IT" && actorUserId
      ? { actorUserId, actorRole }
      : null,
  );
  const createDocument = useCreateAssetDocument();
  const confirmDocument = useConfirmAssetDocument();

  const [userId, setUserId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [conditions, setConditions] = useState<Record<string, AssetCondition>>({});
  const [linkedTicketId, setLinkedTicketId] = useState("");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState<AssetDocument | null>(null);
  const [pdfReady, setPdfReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const staff = usersQuery.data ?? [];
  const assetById = useMemo(
    () => new Map(assets.map((item) => [item.id, item])),
    [assets],
  );
  const ticketOptions = useMemo(
    () =>
      (ticketsQuery.data ?? []).map((t) => ({
        id: t.id,
        ticketNo: t.ticketNo,
        title: t.title,
        status: t.status,
      })),
    [ticketsQuery.data],
  );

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
              deletionReason: null,
              managedBy: scope === "IT" ? "DI" : "ADMIN",
              currentDepartmentId: null,
              currentDepartment: null,
              hasManufacturerWarranty: false,
              warrantyStartDate: null,
              warrantyEndDate: null,
              warrantyVendor: null,
              warrantyNotes: null,
              invoiceNumber: null,
              invoiceVendor: null,
              invoicePhysicalLocation: null,
              createdAt: "",
              updatedAt: "",
              assignments: [],
              _count: { assignments: 1, repairs: 0 },
            } satisfies Asset),
        };
      });
  }, [assignments, assets, kind, scope, userId]);

  const defaultConditionFor = (asset: Asset): AssetCondition => {
    if (kind === "HANDOVER") return defaultHandoverCondition(asset);
    return asset.condition;
  };

  useEffect(() => {
    if (!open) return;
    setUserId(presetUserId ?? "");
    setLinkedTicketId("");
    setNotes("");
    setDraft(null);
    setPdfReady(false);
    setConditions({});
  }, [open, presetUserId, kind]);

  useEffect(() => {
    if (!open) return;
    // Start with nothing selected — user must pick assets for Handover / Return / Clearance.
    setSelectedIds([]);
    setDraft(null);
    setPdfReady(false);
    setConditions((current) => {
      const next: Record<string, AssetCondition> = {};
      for (const row of selectable) {
        next[row.assetId] = current[row.assetId] ?? defaultConditionFor(row.asset);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults recompute when selectable/kind changes
  }, [open, selectable, userId, kind]);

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

  const setCondition = (assetId: string, condition: AssetCondition) => {
    setConditions((current) => ({ ...current, [assetId]: condition }));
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
        conditions: selectedRows.map((row) => ({
          assetId: row.assetId,
          condition: conditions[row.assetId] ?? defaultConditionFor(row.asset),
        })),
        linkedTicketId: scope === "IT" && linkedTicketId ? linkedTicketId : undefined,
        notes: notes.trim() || undefined,
        actorUserId,
        actorRole,
      });
      setDraft(document);
      const pdfAssets = (document.assets ?? selectedRows.map((row) => row.asset)).map((asset) => {
        const full = assetById.get(asset.id);
        const activeSeal = full?.scotSeals?.find((s) => s.isActive);
        return {
          assetCode: asset.assetCode,
          name: asset.name,
          type: full?.type ?? asset.type ?? "—",
          brand: full?.brand ?? null,
          model: full?.model ?? null,
          serialNumber: asset.serialNumber,
          sealNo: activeSeal?.sealNumber ?? null,
          condition:
            conditions[asset.id] ??
            (document.conditions?.[asset.id] as AssetCondition | undefined) ??
            asset.condition,
        };
      });

      // Compute complete updated employee assignment list in this category for Section 2 of Handover / Return PDFs
      const existingEmployeeRows = assignments
        .filter(
          (row) =>
            !row.returnedAt &&
            row.userId === userId &&
            (row.asset?.category ?? assetById.get(row.assetId)?.category) === scope,
        )
        .map((row) => {
          const full = assetById.get(row.assetId);
          const activeSeal = full?.scotSeals?.find((s) => s.isActive);
          return {
            assignmentId: row.id,
            assetId: row.assetId,
            assetCode: row.asset?.assetCode ?? full?.assetCode ?? "—",
            name: row.asset?.name ?? full?.name ?? "Asset",
            type: full?.type ?? "—",
            brand: full?.brand ?? null,
            model: full?.model ?? null,
            serialNumber: full?.serialNumber ?? "N/A",
            sealNo: activeSeal?.sealNumber ?? null,
            condition: full?.condition ?? ("GOOD" as AssetCondition),
            isTemporary: row.isTemporary,
          };
        });

      let currentAssignedAfter: typeof pdfAssets | undefined;
      if (kind === "HANDOVER") {
        const existingAssetIds = new Set(existingEmployeeRows.map((r) => r.assetId));
        currentAssignedAfter = [
          ...existingEmployeeRows.map(
            ({ assetCode, name, type, brand, model, serialNumber, sealNo, condition, isTemporary }) => ({
              assetCode,
              name,
              type,
              brand,
              model,
              serialNumber,
              sealNo,
              condition,
              isTemporary,
            }),
          ),
          ...pdfAssets.filter(
            (_, idx) => !existingAssetIds.has(selectedRows[idx]?.assetId ?? ""),
          ),
        ];
      } else if (kind === "RETURN") {
        const returningAssignmentIds = new Set(
          selectedRows.map((r) => r.assignmentId).filter(Boolean),
        );
        currentAssignedAfter = existingEmployeeRows
          .filter((r) => !returningAssignmentIds.has(r.assignmentId))
          .map(
            ({ assetCode, name, type, brand, model, serialNumber, sealNo, condition, isTemporary }) => ({
              assetCode,
              name,
              type,
              brand,
              model,
              serialNumber,
              sealNo,
              condition,
              isTemporary,
            }),
          );
      }

      const linkedTicketObj =
        document.linkedTicket ??
        ticketOptions.find((t) => t.id === linkedTicketId) ??
        null;
      const linkedTicketLabel = linkedTicketObj
        ? `${linkedTicketObj.ticketNo} — ${linkedTicketObj.title}`
        : null;

      try {
        await downloadAssetDocumentPdf({
          kind,
          documentNo: document.documentNo,
          logoUrl: settingsQuery.data?.campusLogoUrl,
          employee: {
            fullName: document.employee.fullName,
            firstName: document.employee.firstName,
            lastName: document.employee.lastName,
            employeeId: document.employee.employeeId,
            email: document.employee.email,
            departmentName: document.employee.department?.name,
          },
          issuedByName: formatStaffCardName(document.issuedBy),
          assets: pdfAssets,
          currentAssignedAfter,
          linkedTicketLabel,
          notes: document.notes,
          categoryLabel: noun,
        });
        toast.success("PDF downloaded with complete updated assignment list");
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
            aria-labelledby="asset-document-title"
            initial={{ scale: 0.98, y: 28, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-card shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl dark:border-border"
          >
            <MobileSheetHandle />
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-border">
              <div className="min-w-0 flex-1">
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
                className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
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
                  includeInactive={kind !== "HANDOVER"}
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
                  <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-200/80 p-2 dark:border-border">
                    {selectable.map((row) => {
                      const checked = selectedIds.includes(row.key);
                      const condition =
                        conditions[row.assetId] ?? defaultConditionFor(row.asset);
                      return (
                        <div
                          key={row.key}
                          className={cn(
                            "flex flex-col gap-2 rounded-lg px-3 py-2 sm:flex-row sm:items-center sm:gap-3",
                            checked && "bg-muted/40",
                            draft && "opacity-70",
                          )}
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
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
                                {row.asset.serialNumber}
                                {kind === "HANDOVER"
                                  ? ` · Default ${ASSET_CONDITION_LABELS[defaultConditionFor(row.asset)]}`
                                  : ` · Current ${ASSET_CONDITION_LABELS[row.asset.condition]}`}
                              </span>
                            </span>
                          </label>
                          <label className="flex shrink-0 items-center gap-2 sm:pl-0 pl-7">
                            <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                              Condition
                            </span>
                            <select
                              value={condition}
                              disabled={Boolean(draft) || !checked}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) =>
                                setCondition(row.assetId, event.target.value as AssetCondition)
                              }
                              className={conditionSelectClass}
                              aria-label={`Condition for ${row.asset.assetCode}`}
                            >
                              {ASSET_CONDITIONS.map((value) => (
                                <option key={value} value={value}>
                                  {ASSET_CONDITION_LABELS[value]}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {scope === "IT" && (
                <div>
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <Ticket className="size-3.5 text-steel" />
                    Linked Helpdesk issue ticket (optional)
                  </span>
                  <SearchableTicketSelect
                    tickets={ticketOptions}
                    value={linkedTicketId}
                    onChange={(val) => {
                      setLinkedTicketId(val);
                      setDraft(null);
                      setPdfReady(false);
                    }}
                    loading={ticketsQuery.isLoading}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Link a Helpdesk ticket if this handover or return is related to an IT issue.
                  </p>
                </div>
              )}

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

            <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 sm:py-4 dark:border-border [&_button]:h-11 [&_button]:w-full [&_button]:justify-center [&_button]:rounded-xl sm:[&_button]:h-9 sm:[&_button]:w-auto sm:[&_button]:rounded-lg">
              <button
                type="button"
                onClick={onClose}
                className="btn-outline h-9 rounded-lg px-3 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <WriteButton
                type="button"
                pending={createDocument.isPending || (busy && !draft)}
                disabled={!selectedRows.length || !userId || Boolean(draft && pdfReady) || Boolean(busy && draft)}
                onClick={() => generatePdf()}
                className="btn-outline inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                <FileText className="size-3.5" />
                {busy && !draft ? "Generating…" : draft ? "PDF generated" : "Generate PDF"}
              </WriteButton>
              <WriteButton
                type="button"
                pending={confirmDocument.isPending || (busy && Boolean(draft))}
                disabled={!draft || !pdfReady}
                onClick={() => confirm()}
                className="btn-primary h-9 rounded-lg px-3 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {busy && draft ? "Confirming…" : meta.confirmLabel}
              </WriteButton>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
