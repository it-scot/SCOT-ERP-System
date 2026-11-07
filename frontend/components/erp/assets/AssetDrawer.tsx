"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  AirVent,
  Archive,
  Armchair,
  Calendar,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Cpu,
  Hash,
  Keyboard,
  Laptop,
  Monitor,
  Mouse,
  Package,
  Pencil,
  PlusCircle,
  Printer,
  RotateCcw,
  Shield,
  Sofa,
  Table2,
  Tag,
  Trash2,
  UserRound,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { ProcurementConfirmDialog } from "@/components/erp/assets/ProcurementConfirmDialog";
import {
  AssetConditionBadge,
  RepairStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { StatusPill } from "@/components/erp/StatusPill";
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
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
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
  type AssetStatus,
  type RepairStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /laptop|notebook/i, icon: Laptop },
  { match: /desktop|pc|tower/i, icon: Cpu },
  { match: /monitor|display|screen/i, icon: Monitor },
  { match: /keyboard/i, icon: Keyboard },
  { match: /mouse/i, icon: Mouse },
  { match: /printer|toner|scanner/i, icon: Printer },
  { match: /desk|table/i, icon: Table2 },
  { match: /chair|aeron/i, icon: Armchair },
  { match: /sofa|couch/i, icon: Sofa },
  { match: /cabinet|drawer|filing/i, icon: Archive },
  { match: /air.?condition|ac\b|split/i, icon: AirVent },
];

const MOVEMENT_META: Record<
  AssetMovementType,
  { icon: LucideIcon; tone: string; label: string }
> = {
  CREATED: {
    icon: PlusCircle,
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    label: "Created",
  },
  UPDATED: {
    icon: Pencil,
    tone: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-700",
    label: "Updated",
  },
  ASSIGNED: {
    icon: UserRound,
    tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    label: "Assigned",
  },
  RETURNED: {
    icon: RotateCcw,
    tone: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
    label: "Returned",
  },
  REPAIR_OPENED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Repair opened",
  },
  REPAIR_UPDATED: {
    icon: Wrench,
    tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Repair updated",
  },
  STATUS_CHANGED: {
    icon: CircleDot,
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
    label: "Status changed",
  },
  RETIRED: {
    icon: Archive,
    tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
    label: "Retired",
  },
};

const REPAIR_ICON: Record<RepairStatus, LucideIcon> = {
  PENDING: ClipboardList,
  IN_PROGRESS: Wrench,
  COMPLETED: CheckCircle2,
  CANNOT_REPAIR: X,
};

function typeIcon(type: string): LucideIcon {
  return TYPE_ICONS.find((row) => row.match.test(type))?.icon ?? Package;
}

function DetailStatusBadge({ status }: { status: AssetStatus }) {
  const label = ASSET_STATUS_LABELS[status];
  const styles: Record<AssetStatus, string> = {
    AVAILABLE:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    ASSIGNED:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    UNDER_REPAIR:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    RETIRED:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        styles[status],
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full bg-current",
          status === "UNDER_REPAIR" && "animate-pulse",
        )}
      />
      {label}
    </span>
  );
}

export function AssetDrawer({
  asset,
  onClose,
  onEdit,
  onAssign,
  onRepair,
  onLoanReplacement,
}: {
  asset: Asset;
  onClose: () => void;
  onEdit: () => void;
  onAssign: () => void;
  onRepair: () => void;
  onLoanReplacement?: () => void;
}) {
  const actor = useDashboardActor();
  const deleteAsset = useDeleteAsset();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const detailQuery = useAsset(asset.id);
  const historyQuery = useAssetHistory(asset.id);
  const assignmentsQuery = useAssetAssignments({ assetId: asset.id });
  const detail = detailQuery.data ?? asset;
  const assignee = currentAssignee(detail);
  const repairs = detail.repairs ?? [];
  const assignments = assignmentsQuery.data ?? detail.assignments ?? [];
  const movements = historyQuery.data ?? [];
  const specs = specEntries(detail.specifications);
  const TypeIcon = typeIcon(detail.type);
  const canDelete = detail.status === "AVAILABLE" && Boolean(actor.user?.id);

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

  return (
    <TooltipProvider delayDuration={200}>
      <motion.button
        type="button"
        aria-label="Close asset details"
        className="fixed inset-0 z-[70] bg-navy/40 backdrop-blur-sm dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-labelledby="asset-detail-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-xl flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border"
      >
        <div className="relative overflow-hidden border-b border-slate-200/80 dark:border-border">
          <div className="absolute inset-0 bg-gradient-to-br from-[#071b3c] via-[#0f2a52] to-[#224c94]" />
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-[#f4b700]/15 blur-2xl" />
          <div className="relative flex items-start gap-4 px-5 py-5">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-sm">
              <TypeIcon className="size-8" strokeWidth={1.6} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs text-white/70">{detail.assetCode}</p>
              <h2
                id="asset-detail-title"
                className="mt-1 font-sans text-xl font-bold tracking-tight text-white"
              >
                {detail.name}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <DetailStatusBadge status={detail.status} />
                <AssetConditionBadge condition={detail.condition} />
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                  <Tag className="size-3" />
                  {detail.type}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 shrink-0 place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-200/80 bg-slate-50/70 px-5 py-3 dark:border-border dark:bg-muted/30">
          <ActionButton
            icon={Pencil}
            label="Edit"
            onClick={onEdit}
            variant="ghost"
          />
          {detail.status === "AVAILABLE" && (
            <ActionButton
              icon={UserRound}
              label="Assign"
              onClick={onAssign}
              variant="primary"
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

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <MetaCard icon={Package} label="Brand" value={detail.brand} />
            <MetaCard icon={Cpu} label="Model" value={detail.model} />
            <MetaCard icon={Hash} label="Serial" value={detail.serialNumber} mono />
            <MetaCard icon={Calendar} label="Purchased" value={formatAssetDate(detail.purchaseDate)} />
            <MetaCard icon={Shield} label="Managed by" value={assetManagedByLabel(detail.managedBy)} />
            <MetaCard
              icon={UserRound}
              label="Assigned to"
              value={assignee ? assignmentLabel(assignee) : "Unassigned"}
            />
          </section>

          {specs.length > 0 && (
            <section>
              <SectionTitle>Specifications</SectionTitle>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {specs.map((spec) => (
                  <div
                    key={spec.key}
                    className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2.5 transition-colors hover:bg-muted/40 dark:border-border dark:bg-card/80"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-50 text-base dark:bg-muted/50">
                      {spec.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="font-sans text-[11px] text-slate-500">{spec.label}</p>
                      <p className="mt-0.5 truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                        {spec.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {detail.status === "RETIRED" && detail.deletionReason && (
            <section className="rounded-xl border border-rose-200/70 bg-rose-50/60 px-3 py-2.5 dark:border-rose-900/50 dark:bg-rose-950/30">
              <p className="font-sans text-[11px] font-medium uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Deletion reason
              </p>
              <p className="mt-1 font-sans text-sm text-rose-900 dark:text-rose-100">
                {detail.deletionReason}
              </p>
            </section>
          )}

          {detail.notes && (
            <section className="rounded-xl border border-amber-200/70 bg-amber-50/60 px-3 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
              <p className="font-sans text-[11px] font-medium uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Notes
              </p>
              <p className="mt-1 font-sans text-sm text-amber-900/90 dark:text-amber-100/90">
                {detail.notes}
              </p>
            </section>
          )}

          <section>
            <SectionTitle>Assignment history</SectionTitle>
            {assignments.length === 0 ? (
              <EmptyState text="No assignments yet." />
            ) : (
              <ol className="relative mt-3 space-y-0 pl-1">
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
                        {index === 0 && row.assignedBy?.fullName && (
                          <p className="mt-1 font-sans text-[11px] text-slate-400">
                            Issued by {row.assignedBy.fullName}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section>
            <SectionTitle>Repair history</SectionTitle>
            {repairs.length === 0 ? (
              <EmptyState text="No repairs recorded." />
            ) : (
              <ul className="mt-3 space-y-2.5">
                {repairs.map((repair) => {
                  const Icon = REPAIR_ICON[repair.status];
                  const active = repair.status === "IN_PROGRESS" || repair.status === "PENDING";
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
                          <Icon className={cn("size-4", repair.status === "IN_PROGRESS" && "animate-pulse")} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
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
          </section>

          <section>
            <SectionTitle>Activity</SectionTitle>
            {movements.length === 0 ? (
              <EmptyState text="No movement history yet." />
            ) : (
              <ul className="mt-3 space-y-2">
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
                          <TooltipContent side="top" className="bg-navy text-white dark:bg-primary">
                            {formatAssetDateTime(row.createdAt)}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </motion.aside>

      <ProcurementConfirmDialog
        open={deleteOpen}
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
    </TooltipProvider>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-sans text-xs font-semibold tracking-wider text-slate-500 uppercase">
      {children}
    </h3>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center font-sans text-xs text-slate-500 dark:border-border">
      {text}
    </p>
  );
}

function MetaCard({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 transition-colors hover:bg-muted/40 dark:border-border dark:bg-card/80">
      <div className="flex items-center gap-1.5 text-slate-400">
        <Icon className="size-3.5" />
        <p className="font-sans text-[11px]">{label}</p>
      </div>
      <p
        className={cn(
          "mt-1.5 truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100",
          mono && "font-mono text-xs",
        )}
      >
        {value}
      </p>
    </div>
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
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98]",
        variant === "primary" &&
          "bg-steel text-primary-foreground shadow-sm",
        variant === "ghost" &&
          "border border-slate-200 bg-card hover:bg-muted dark:border-border",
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
