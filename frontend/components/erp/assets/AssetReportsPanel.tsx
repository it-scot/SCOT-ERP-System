"use client";

import { Download, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AssetDocumentDialog } from "@/components/erp/assets/AssetDocumentDialog";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  useAssetAssignments,
  useAssetRepairs,
  useAssets,
  useProcurement,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { downloadAssetReportPdf } from "@/lib/asset-report-pdf";
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  ASSET_STATUSES,
  PROCUREMENT_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUSES,
  assignmentLabel,
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  formatMoney,
  type AssetCategory,
  type AssetDocumentType,
  type AssetStatus,
  type ProcurementStatus,
  type RepairStatus,
} from "@/lib/assets";

const DI_KINDS = ["register", "assignments", "repairs", "procurement"] as const;
const ADMIN_KINDS = ["register", "assignments", "procurement"] as const;

type ReportKind = (typeof DI_KINDS)[number];

const KIND_LABELS: Record<ReportKind, string> = {
  register: "Asset register",
  assignments: "Assignment summary",
  repairs: "Repair history",
  procurement: "Procurement status",
};

const field =
  "h-9 rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring";

export function AssetReportsPanel({ scope }: { scope: AssetCategory }) {
  const isAdmin = scope === "NON_IT";
  const kinds = isAdmin ? ADMIN_KINDS : DI_KINDS;
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const [kind, setKind] = useState<ReportKind>("register");
  const [status, setStatus] = useState("ALL");
  const [exporting, setExporting] = useState(false);
  const [documentKind, setDocumentKind] = useState<AssetDocumentType | null>(null);

  const assetsQuery = useAssets({ category: scope });
  const assignmentsQuery = useAssetAssignments();
  const repairsQuery = useAssetRepairs(undefined, { enabled: !isAdmin });
  const procurementQuery = useProcurement();

  const assets = assetsQuery.data ?? [];
  const assignments = (assignmentsQuery.data ?? []).filter((row) => {
    const asset = assets.find((item) => item.id === row.assetId);
    return (row.asset?.category ?? asset?.category) === scope;
  });
  const repairs = (repairsQuery.data ?? []).filter((row) => {
    const asset = assets.find((item) => item.id === row.assetId);
    return (row.asset?.category ?? asset?.category) === scope;
  });
  const requests = procurementQuery.data ?? [];

  const noun = isAdmin ? "Non-IT" : "IT";
  const title = `${noun} ${KIND_LABELS[kind]}`;

  const preview = useMemo(() => {
    if (kind === "register") {
      const rows = assets.filter((asset) => status === "ALL" || asset.status === status);
      return {
        filters: [`Category: ${noun}`, `Status: ${status === "ALL" ? "All" : ASSET_STATUS_LABELS[status as AssetStatus]}`],
        columns: ["Code", "Name", "Type", "Serial", "Assigned to", "Status", "Condition"],
        rows: rows.map((asset) => [
          asset.assetCode,
          asset.name,
          asset.type,
          asset.serialNumber,
          assignmentLabel(currentAssignee(asset)),
          ASSET_STATUS_LABELS[asset.status],
          ASSET_CONDITION_LABELS[asset.condition],
        ]),
        filename: `scot-${isAdmin ? "non-it" : "it"}-asset-register`,
      };
    }
    if (kind === "assignments") {
      const rows = assignments.filter((row) => (status === "ACTIVE" ? !row.returnedAt : true));
      return {
        filters: [`Category: ${noun}`, status === "ACTIVE" ? "Current assignments only" : "All assignment history"],
        columns: ["Code", "Asset", "Assigned to", "Issued", "Returned", "Type"],
        rows: rows.map((row) => [
          row.asset?.assetCode ?? "—",
          row.asset?.name ?? "—",
          row.user.fullName,
          formatAssetDateTime(row.assignedAt),
          row.returnedAt ? formatAssetDateTime(row.returnedAt) : "Current",
          row.isTemporary ? "Temporary" : "Standard",
        ]),
        filename: `scot-${isAdmin ? "non-it" : "it"}-assignments`,
      };
    }
    if (kind === "repairs") {
      const rows = repairs.filter((row) => status === "ALL" || row.status === status);
      return {
        filters: [`Category: ${noun}`, `Status: ${status === "ALL" ? "All" : REPAIR_STATUS_LABELS[status as RepairStatus]}`],
        columns: ["Asset", "Fault", "Type", "Status", "Opened", "Ticket"],
        rows: rows.map((row) => [
          row.asset?.assetCode ?? "—",
          row.faultDescription,
          row.repairType === "INTERNAL" ? "Internal" : "External",
          REPAIR_STATUS_LABELS[row.status],
          formatAssetDate(row.createdAt),
          row.linkedTicket?.ticketNo ?? "—",
        ]),
        filename: "scot-it-repair-history",
      };
    }
    const rows = requests.filter((row) => status === "ALL" || row.status === status);
    return {
      filters: [`Status: ${status === "ALL" ? "All" : PROCUREMENT_STATUS_LABELS[status as ProcurementStatus]}`],
      columns: ["Title", "Qty", "Requested by", "Status", "Selected quote", "Ticket"],
      rows: rows.map((row) => {
        const selected = row.quotations.find((quote) => quote.isSelected);
        return [
          row.title,
          String(row.quantity),
          row.requestedBy.fullName,
          PROCUREMENT_STATUS_LABELS[row.status],
          selected ? `${selected.supplierName} · ${formatMoney(selected.amount)}` : "—",
          row.linkedTicket?.ticketNo ?? "—",
        ];
      }),
      filename: "scot-procurement-status",
    };
  }, [assignments, assets, isAdmin, kind, noun, repairs, requests, status]);

  const loading =
    assetsQuery.isLoading ||
    assignmentsQuery.isLoading ||
    repairsQuery.isLoading ||
    procurementQuery.isLoading;

  const exportPdf = async () => {
    setExporting(true);
    try {
      await downloadAssetReportPdf({
        title,
        filename: preview.filename,
        filters: preview.filters,
        columns: preview.columns,
        rows: preview.rows,
      });
      toast.success("Report downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export PDF");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
        <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Asset documents
        </h2>
        <p className="mt-1 font-sans text-xs text-slate-500">
          Generate Handover, Return, or Clearance PDFs with selectable assets. Numbers use AH / AR / AC prefixes.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { id: "HANDOVER" as const, label: "Handover Asset" },
              { id: "RETURN" as const, label: "Return Asset" },
              { id: "CLEARANCE" as const, label: "Clearance Asset" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!actorUserId}
              onClick={() => setDocumentKind(item.id)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-border"
            >
              <FileText className="size-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {kinds.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              setKind(option);
              setStatus("ALL");
            }}
            className={`h-9 rounded-lg border px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] ${
              kind === option
                ? "border-gold bg-navy text-navy-foreground"
                : "border-slate-200/80 bg-white/80 dark:border-border dark:bg-card"
            }`}
          >
            {KIND_LABELS[option]}
          </button>
        ))}
        {kind === "register" && (
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={field} aria-label="Status">
            <option value="ALL">All statuses</option>
            {ASSET_STATUSES.map((value) => (
              <option key={value} value={value}>
                {ASSET_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        )}
        {kind === "assignments" && (
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={field} aria-label="Assignment filter">
            <option value="ALL">All history</option>
            <option value="ACTIVE">Current only</option>
          </select>
        )}
        {kind === "repairs" && (
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={field} aria-label="Repair status">
            <option value="ALL">All statuses</option>
            {REPAIR_STATUSES.map((value) => (
              <option key={value} value={value}>
                {REPAIR_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        )}
        {kind === "procurement" && (
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={field} aria-label="Procurement status">
            <option value="ALL">All statuses</option>
            {Object.entries(PROCUREMENT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          disabled={loading || exporting}
          onClick={() => void exportPdf()}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg bg-steel px-4 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
        >
          <Download className="size-3.5" />
          {exporting ? "Preparing PDF…" : "Download PDF"}
        </button>
      </div>

      <p className="font-sans text-xs text-slate-500">
        {title} · {preview.filters.join(" · ")} · {preview.rows.length} row{preview.rows.length === 1 ? "" : "s"}
      </p>

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      ) : preview.rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">No rows for these filters</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
          <table className="min-w-[720px] w-full text-left text-sm">
            <thead className="border-b bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
              <tr>
                {preview.columns.map((column) => (
                  <th key={column} className="px-4 py-3 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="font-sans text-slate-700 dark:text-slate-300">
              {preview.rows.map((row, index) => (
                <tr key={`${kind}-${index}`} className="border-b last:border-0 dark:border-border/60">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-4 py-3">
                      {cell === "Temporary" ? <StatusPill status="Temporary" /> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {actorUserId && (
        <AssetDocumentDialog
          open={Boolean(documentKind)}
          kind={documentKind ?? "HANDOVER"}
          scope={scope}
          actorUserId={actorUserId}
          assets={assets}
          assignments={assignmentsQuery.data ?? []}
          onClose={() => setDocumentKind(null)}
        />
      )}
    </div>
  );
}
