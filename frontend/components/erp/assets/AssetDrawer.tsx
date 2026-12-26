"use client";

import { useRef, useState } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import {
  Activity,
  Archive,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Cpu,
  FileText,
  Hash,
  History,
  ListChecks,
  NotebookPen,
  Package,
  Pencil,
  PlusCircle,
  RotateCcw,
  Shield,
  ShieldCheck,
  Tag,
  Ticket,
  Trash2,
  UserRound,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  resolveAssetTypeIcon,
  resolveSpecIcon,
} from "@/components/erp/assets/asset-type-icon";
import { ProcurementConfirmDialog } from "@/components/erp/assets/ProcurementConfirmDialog";
import {
  AssetConditionBadge,
  RepairStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { AssetWarrantyPanels } from "@/components/erp/assets/AssetWarrantyPanels";
import { IssueScotSealDialog } from "@/components/erp/assets/IssueScotSealDialog";
import { ReturnToStockDialog } from "@/components/erp/assets/ReturnToStockDialog";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  DrawerDarkHeader,
  DrawerMetaRow,
  DrawerSection,
} from "@/components/erp/tasks/DrawerMeta";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useAsset,
  useAssetAssignments,
  useAssetHistory,
  useDeleteAsset,
  useIssueScotSeal,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  assetManagedByLabel,
  assetScopeRole,
  assignmentLabel,
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  formatRelativeTime,
  partsList,
  REPAIR_TYPE_LABELS,
  specEntries,
  type Asset,
  type AssetMovementType,
  type RepairStatus,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";
import type { ApplyScotSealValues } from "@/components/erp/assets/ApplyScotSealDialog";

const MOVEMENT_META: Record<
  AssetMovementType,
  { icon: LucideIcon; tone: string }
> = {
  CREATED: {
    icon: PlusCircle,
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  },
  UPDATED: {
    icon: Pencil,
    tone: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-700",
  },
  ASSIGNED: {
    icon: UserRound,
    tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
  },
  RETURNED: {
    icon: RotateCcw,
    tone: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
  },
  REPAIR_OPENED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  },
  REPAIR_UPDATED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  },
  STATUS_CHANGED: {
    icon: CircleDot,
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
  },
  RETIRED: {
    icon: Archive,
    tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
  },
};

const REPAIR_ICON: Record<RepairStatus, LucideIcon> = {
  PENDING: ClipboardList,
  IN_PROGRESS: Wrench,
  COMPLETED: CheckCircle2,
  CANNOT_REPAIR: X,
};

export function AssetDrawer({
  asset,
  onClose,
  onEdit,
  onAssign,
  onRepair,
  onLoanReplacement,
}: {
  asset: Asset | null;
  onClose: () => void;
  onEdit: () => void;
  onAssign: () => void;
  onRepair: () => void;
  onLoanReplacement?: () => void;
}) {
  const cached = useRef<Asset | null>(asset);
  if (asset) cached.current = asset;
  const display = asset ?? cached.current;
  const open = Boolean(asset);
  const actor = useDashboardActor();
  useAutoReadNotifications(
    actor.user?.id ?? null,
    open && display ? { assetId: display.id } : null,
  );
  const deleteAsset = useDeleteAsset();
  const issueSeal = useIssueScotSeal();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [issueSealOpen, setIssueSealOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const activeAssetId = open && display ? display.id : null;
  const detailQuery = useAsset(activeAssetId);
  const historyQuery = useAssetHistory(activeAssetId);
  const assignmentsQuery = useAssetAssignments(
    { assetId: activeAssetId ?? undefined },
    { enabled: Boolean(activeAssetId) },
  );
  if (!display) return null;
  const detail = detailQuery.data ?? display;
  const assignee = currentAssignee(detail);
  const repairs = detail.repairs ?? [];
  const assignments = assignmentsQuery.data ?? detail.assignments ?? [];
  const movements = historyQuery.data ?? [];
  const specs = specEntries(detail.specifications);
  const TypeIcon = resolveAssetTypeIcon(detail.type);
  const canDelete = detail.status === "AVAILABLE" && Boolean(actor.user?.id);
  const canIssueSeal = detail.status !== "RETIRED" && Boolean(actor.user?.id);
  const canReturnToStock =
    Boolean(assignee) && detail.status !== "RETIRED" && Boolean(actor.user?.id);
  const stockPoolLabel = detail.category === "IT" ? "Stock - DI" : "Stock - Admin";

  const handleConfirmDelete = async () => {
    if (!actor.user?.id) return;
    await deleteAsset.mutateAsync({
      id: detail.id,
      actorUserId: actor.user.id,
      actorRole: assetScopeRole(detail.category),
      reason: deleteReason.trim() || undefined,
    });
    setDeleteOpen(false);
    setDeleteReason("");
    onClose();
  };

  const handleIssueSeal = async (values: ApplyScotSealValues) => {
    if (!actor.user?.id) return;
    try {
      await issueSeal.mutateAsync({
        assetId: detail.id,
        sealNumber: values.sealNumber,
        appliedDate: values.sealAppliedDate,
        validUntil: values.sealValidUntil || null,
        notes: values.sealNotes,
        actorUserId: actor.user.id,
        actorRole: assetScopeRole(detail.category),
      });
      setIssueSealOpen(false);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <ViewDrawerChrome
        open={open}
        onClose={onClose}
        labelledBy="asset-detail-title"
        panelClassName="max-w-md sm:max-w-xl"
      >
        <DrawerDarkHeader
          eyebrow={detail.assetCode}
          title={detail.name}
          subtitle={detail.type}
          icon={TypeIcon}
          onClose={onClose}
          badges={
            <>
              <StatusPill status={ASSET_STATUS_LABELS[detail.status]} />
              <AssetConditionBadge condition={detail.condition} />
              <StatusPill status={detail.category === "IT" ? "IT" : "Non-IT"} />
            </>
          }
        />

        <div className="flex flex-wrap gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-border dark:bg-muted/30 sm:px-5">
          <ActionButton icon={Pencil} label="Edit" onClick={onEdit} variant="ghost" />
          {detail.status === "AVAILABLE" && (
            <ActionButton
              icon={UserRound}
              label="Assign"
              onClick={onAssign}
              variant="primary"
            />
          )}
          {canReturnToStock && (
            <ActionButton
              icon={RotateCcw}
              label={`Return to ${stockPoolLabel}`}
              onClick={() => setReturnOpen(true)}
              variant="warning"
            />
          )}
          {detail.status !== "RETIRED" && (
            <ActionButton
              icon={Wrench}
              label="Record repair"
              onClick={onRepair}
              variant="ghost"
            />
          )}
          {canIssueSeal && (
            <ActionButton
              icon={ShieldCheck}
              label="Issue SCOT Seal"
              onClick={() => setIssueSealOpen(true)}
              variant="ghost"
            />
          )}
          {onLoanReplacement && (
            <ActionButton
              icon={RotateCcw}
              label="Loan replacement"
              onClick={onLoanReplacement}
              variant="warning"
            />
          )}
          {canDelete && (
            <ActionButton
              icon={Trash2}
              label="Delete"
              onClick={() => {
                setDeleteReason("");
                setDeleteOpen(true);
              }}
              variant="danger"
            />
          )}
        </div>

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <DrawerSection title="Details" icon={ListChecks} delay={0.04}>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <DrawerMetaRow icon={Tag} label="Type" value={detail.type || "—"} />
              <DrawerMetaRow icon={Package} label="Brand" value={detail.brand || "—"} />
              <DrawerMetaRow icon={Cpu} label="Model" value={detail.model || "—"} />
              <DrawerMetaRow
                icon={Hash}
                label="Serial"
                value={detail.serialNumber || "—"}
              />
              <DrawerMetaRow
                icon={CalendarClock}
                label="Assigned"
                value={assignee ? assignmentLabel(assignee) : "Unassigned"}
              />
              <DrawerMetaRow
                icon={Calendar}
                label="Purchased"
                value={formatAssetDate(detail.purchaseDate)}
              />
              <DrawerMetaRow
                icon={ShieldCheck}
                label="Condition"
                value={ASSET_CONDITION_LABELS[detail.condition]}
              />
              <DrawerMetaRow
                icon={CircleDot}
                label="Status"
                value={ASSET_STATUS_LABELS[detail.status]}
              />
              <DrawerMetaRow
                icon={Shield}
                label="Managed by"
                value={assetManagedByLabel(detail.managedBy)}
              />
              {assignee?.assignedAt && (
                <DrawerMetaRow
                  icon={CalendarClock}
                  label="Assigned on"
                  value={formatAssetDateTime(assignee.assignedAt)}
                />
              )}
            </div>
          </DrawerSection>

          {specs.length > 0 && (
            <DrawerSection title="Specifications" icon={FileText} delay={0.08}>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {specs.map((spec) => (
                  <DrawerMetaRow
                    key={spec.key}
                    icon={resolveSpecIcon(spec.iconKey)}
                    label={spec.label}
                    value={spec.value}
                  />
                ))}
              </div>
            </DrawerSection>
          )}

          <AssetWarrantyPanels asset={detail} baseDelay={0.09} />

          {detail.status === "RETIRED" && detail.deletionReason && (
            <DrawerSection title="Deletion reason" icon={Trash2} delay={0.1}>
              <p className="font-sans text-sm text-rose-800 dark:text-rose-200">
                {detail.deletionReason}
              </p>
            </DrawerSection>
          )}

          {detail.notes && (
            <DrawerSection title="Notes" icon={NotebookPen} delay={0.12}>
              <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {detail.notes}
              </p>
            </DrawerSection>
          )}

          <DrawerSection title="Assignment history" icon={History} delay={0.14}>
            {assignments.length === 0 ? (
              <EmptyState text="No assignments yet." />
            ) : (
              <ol className="relative space-y-0 pl-1">
                <div className="absolute top-3 bottom-3 left-[15px] w-px bg-slate-200 dark:bg-border" />
                {assignments.map((row, index) => {
                  const current = !row.returnedAt;
                  return (
                    <li key={row.id} className="relative z-10 flex gap-3 pb-4 last:pb-0">
                      <span
                        className={cn(
                          "mt-1 grid size-8 shrink-0 place-items-center rounded-full border-2 bg-card",
                          current
                            ? "border-blue-500 text-blue-600 dark:border-blue-400 dark:text-blue-300"
                            : "border-slate-200 text-slate-400 dark:border-border",
                        )}
                      >
                        <UserRound className="size-3.5" />
                      </span>
                      <div
                        className={cn(
                          "min-w-0 flex-1 rounded-xl border p-3 transition-colors",
                          current
                            ? "border-blue-200 bg-blue-50/70 shadow-sm dark:border-blue-900 dark:bg-blue-950/30"
                            : "border-slate-200/80 bg-white/80 hover:bg-muted/40 dark:border-border dark:bg-card/80",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {assignmentLabel(row)}
                          </p>
                          {current && (
                            <span className="rounded-full border border-blue-200 bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                              Current
                            </span>
                          )}
                          {row.isTemporary && <StatusPill status="Temporary" />}
                        </div>
                        <p className="mt-1 font-sans text-xs text-slate-500">
                          {formatAssetDateTime(row.assignedAt)}
                          {row.returnedAt
                            ? ` → ${formatAssetDateTime(row.returnedAt)}`
                            : " · active"}
                        </p>
                        {(row.linkedTicket || row.returnTicket) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {row.linkedTicket && (
                              <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                                <Ticket className="size-2.5 shrink-0" />
                                <span className="truncate">
                                  Issue: {row.linkedTicket.ticketNo} · {row.linkedTicket.title}
                                </span>
                              </span>
                            )}
                            {row.returnTicket && (
                              <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-medium text-violet-700 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300">
                                <Ticket className="size-2.5 shrink-0" />
                                <span className="truncate">
                                  Return: {row.returnTicket.ticketNo} · {row.returnTicket.title}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                        {index === 0 && row.assignedBy?.fullName && (
                          <p className="mt-1 font-sans text-[11px] text-slate-400">
                            Issued by {formatStaffCardName(row.assignedBy)}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </DrawerSection>

          {(() => {
            const issueMap = new Map<
              string,
              { id: string; ticketNo: string; title: string; status: string; contexts: string[] }
            >();
            const addIssue = (
              t: { id: string; ticketNo: string; title: string; status: string } | null | undefined,
              context: string,
            ) => {
              if (!t) return;
              const existing = issueMap.get(t.id);
              if (existing) {
                if (!existing.contexts.includes(context)) existing.contexts.push(context);
              } else {
                issueMap.set(t.id, { ...t, contexts: [context] });
              }
            };
            for (const row of assignments) {
              addIssue(row.linkedTicket, "Handover");
              addIssue(row.returnTicket, "Return");
            }
            for (const rep of repairs) {
              addIssue(rep.linkedTicket, "Repair");
            }
            const linkedIssues = Array.from(issueMap.values());
            if (linkedIssues.length === 0) return null;
            return (
              <DrawerSection title="Linked Helpdesk issues" icon={Ticket} delay={0.15}>
                <ul className="space-y-2">
                  {linkedIssues.map((issue) => (
                    <li
                      key={issue.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-3 py-2 dark:border-indigo-900 dark:bg-indigo-950/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                          {issue.ticketNo}
                        </p>
                        <p className="truncate font-sans text-xs text-slate-700 dark:text-slate-200">
                          {issue.title}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {issue.contexts.map((ctx) => (
                          <span
                            key={ctx}
                            className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-card dark:text-indigo-300 dark:ring-indigo-800"
                          >
                            {ctx}
                          </span>
                        ))}
                        <StatusPill status={issue.status.replaceAll("_", " ")} />
                      </div>
                    </li>
                  ))}
                </ul>
              </DrawerSection>
            );
          })()}

          <DrawerSection title="Repair history" icon={Wrench} delay={0.16}>
            {repairs.length === 0 ? (
              <EmptyState text="No repairs recorded." />
            ) : (
              <ul className="space-y-2.5">
                {repairs.map((repair) => {
                  const Icon = REPAIR_ICON[repair.status];
                  const active =
                    repair.status === "IN_PROGRESS" || repair.status === "PENDING";
                  return (
                    <li
                      key={repair.id}
                      className={cn(
                        "rounded-xl border p-3 transition-colors",
                        active
                          ? "border-amber-300 bg-amber-50/80 shadow-sm ring-1 ring-amber-200/60 dark:border-amber-800 dark:bg-amber-950/35 dark:ring-amber-900/40"
                          : "border-slate-200/80 bg-white/80 hover:bg-muted/40 dark:border-border dark:bg-card/80",
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            "grid size-9 shrink-0 place-items-center rounded-lg border",
                            active
                              ? "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "border-slate-200 bg-slate-50 text-slate-500 dark:border-border dark:bg-muted/40",
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-4",
                              repair.status === "IN_PROGRESS" && "animate-pulse",
                            )}
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="break-words font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                              {repair.faultDescription}
                            </p>
                            <RepairStatusBadge status={repair.status} />
                          </div>
                          <p className="mt-1 font-sans text-xs text-slate-500">
                            {REPAIR_TYPE_LABELS[repair.repairType]}
                            {repair.linkedTicket ? ` · ${repair.linkedTicket.ticketNo}` : ""}
                            {` · ${formatAssetDateTime(repair.createdAt)}`}
                          </p>
                          {partsList(repair.partsReplaced).length > 0 && (
                            <p className="mt-1 font-sans text-xs text-slate-500">
                              Parts:{" "}
                              {partsList(repair.partsReplaced)
                                .map((part) => `${part.name} ×${part.quantity}`)
                                .join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </DrawerSection>

          <DrawerSection title="Activity" icon={Activity} delay={0.18}>
            {movements.length === 0 ? (
              <EmptyState text="No movement history yet." />
            ) : (
              <ul className="space-y-2">
                {movements.slice(0, 12).map((row) => {
                  const meta = MOVEMENT_META[row.type] ?? MOVEMENT_META.UPDATED;
                  const Icon = meta.icon;
                  return (
                    <li
                      key={row.id}
                      className="flex items-start gap-3 rounded-xl border border-transparent px-1 py-1.5 transition-colors hover:border-slate-200/80 hover:bg-muted/40 dark:hover:border-border"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border",
                          meta.tone,
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-sans text-sm text-slate-700 dark:text-slate-200">
                          {row.description}
                        </p>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="mt-0.5 font-sans text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                            >
                              {formatRelativeTime(row.createdAt)}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent
                            side="top"
                            className="bg-navy text-white dark:bg-primary"
                          >
                            {formatAssetDateTime(row.createdAt)}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </DrawerSection>
        </div>
      </ViewDrawerChrome>

      <ProcurementConfirmDialog
        open={deleteOpen && open}
        title={`Delete ${detail.assetCode}?`}
        description={`Delete ${detail.assetCode} (${detail.name})? This retires the asset so it no longer appears in the default list. Assigned or under-repair assets cannot be deleted.`}
        confirmLabel="Delete"
        tone="danger"
        confirming={deleteAsset.isPending}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setDeleteReason("");
        }}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      >
        <label className="mt-1 block space-y-1.5">
          <span className="font-sans text-xs font-medium text-slate-600 dark:text-slate-300">
            Reason <span className="font-normal text-slate-400">(optional)</span>
          </span>
          <textarea
            value={deleteReason}
            onChange={(event) => setDeleteReason(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Why is this asset being retired?"
            className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2 font-sans text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
      </ProcurementConfirmDialog>

      <IssueScotSealDialog
        open={issueSealOpen && open}
        asset={detail}
        confirming={issueSeal.isPending}
        onClose={() => setIssueSealOpen(false)}
        onIssue={(values) => {
          void handleIssueSeal(values);
        }}
      />

      {actor.user?.id && (
        <ReturnToStockDialog
          open={returnOpen && open && Boolean(assignee)}
          assignment={assignee}
          asset={detail}
          scope={detail.category}
          actorUserId={actor.user.id}
          onClose={() => setReturnOpen(false)}
        />
      )}
    </TooltipProvider>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center font-sans text-xs text-slate-500 dark:border-border">
      {text}
    </p>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  variant,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  variant: "primary" | "ghost" | "warning" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer",
        variant === "primary" && "btn-primary shadow-sm",
        variant === "ghost" && "btn-outline",
        variant === "warning" &&
          "border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
        variant === "danger" &&
          "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}
