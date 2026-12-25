"use client";

import {
  ClipboardList,
  Download,
  FileCheck2,
  FileOutput,
  FileSpreadsheet,
  FileText,
  RotateCcw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AssetDocumentDialog } from "@/components/erp/assets/AssetDocumentDialog";
import { AssetDrawer } from "@/components/erp/assets/AssetDrawer";
import { ExportAssetsExcelDialog } from "@/components/erp/assets/ExportAssetsExcelDialog";
import {
  AssetConditionBadge,
  AssetStatusBadge,
  ProcurementStatusBadge,
  RepairStatusBadge,
} from "@/components/erp/assets/AssetStatusBadge";
import { SearchableReportFilter } from "@/components/erp/assets/SearchableReportFilter";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  useAssetAssignments,
  useAssetRepairs,
  useAssets,
  useProcurement,
} from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { formatStaffCardName, isInactiveStaff } from "@/lib/users";
import { downloadAssetReportPdf } from "@/lib/asset-report-pdf";
import {
  ASSET_CONDITION_LABELS,
  ASSET_STATUS_LABELS,
  ASSET_STATUSES,
  PROCUREMENT_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUSES,
  assetScopePath,
  assignmentLabel,
  currentAssignee,
  formatAssetDate,
  formatAssetDateTime,
  formatMoney,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
  type AssetDocumentType,
  type AssetStatus,
  type ProcurementRequest,
  type ProcurementStatus,
  type RepairRecord,
  type RepairStatus,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

const clickableRowClass =
  "cursor-pointer transition-colors hover:bg-muted/60 dark:hover:bg-muted/40";

const DI_KINDS = ["register", "assignments", "repairs", "procurement"] as const;
const ADMIN_KINDS = ["register", "assignments", "procurement"] as const;

type ReportKind = (typeof DI_KINDS)[number];

const KIND_LABELS: Record<ReportKind, string> = {
  register: "Asset Register",
  assignments: "Assignment Summary",
  repairs: "Repair History",
  procurement: "Procurement Status",
};

const field =
  "h-9 w-full max-w-full rounded-lg border border-input bg-card px-3 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring sm:w-auto";

const card =
  "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90";

export function AssetReportsPanel({ scope }: { scope: AssetCategory }) {
  const router = useRouter();
  const isAdmin = scope === "NON_IT";
  const kinds = isAdmin ? ADMIN_KINDS : DI_KINDS;
  const actor = useDashboardActor();
  const actorUserId = actor.user?.id ?? null;
  const departmentsQuery = useDepartments();
  const usersQuery = useUsers();
  const settingsQuery = useSettings();
  const [kind, setKind] = useState<ReportKind>("register");
  const [status, setStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [departmentId, setDepartmentId] = useState("ALL");
  const [employeeId, setEmployeeId] = useState("ALL");
  const [assetId, setAssetId] = useState("ALL");
  const [requestedById, setRequestedById] = useState("ALL");
  const [exporting, setExporting] = useState(false);
  const [exportExcelOpen, setExportExcelOpen] = useState(false);
  const [documentKind, setDocumentKind] = useState<AssetDocumentType | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const assetsQuery = useAssets({ category: scope });
  const assignmentsQuery = useAssetAssignments({ category: scope });
  const repairsQuery = useAssetRepairs(undefined, { enabled: !isAdmin });
  const procurementQuery = useProcurement({ category: scope });

  const assets = assetsQuery.data ?? [];
  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedAssetId) ?? null,
    [assets, selectedAssetId],
  );
  const assetsPath = assetScopePath(scope);

  const openAsset = (id: string | null | undefined) => {
    if (!id) {
      toast.error("Asset details are unavailable for this row");
      return;
    }
    setSelectedAssetId(id);
  };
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

  const typeOptions = useMemo(() => {
    return Array.from(new Set(assets.map((asset) => asset.type).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [assets]);

  const employeeOptions = useMemo(() => {
    const staff = (usersQuery.data ?? []).filter((user) => !isInactiveStaff(user));
    return staff
      .map((user) => ({
        id: user.id,
        label: formatStaffCardName(user),
        detail: [
          user.department?.name,
          user.employeeId ? `ID ${user.employeeId}` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        searchText: `${user.fullName} ${user.email} ${user.employeeId ?? ""} ${user.department?.name ?? ""}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [usersQuery.data]);

  const assetOptions = useMemo(() => {
    return [...assets]
      .sort((a, b) => a.assetCode.localeCompare(b.assetCode))
      .map((asset) => ({
        id: asset.id,
        label: `${asset.assetCode} · ${asset.name}`,
        detail: asset.type,
        searchText: `${asset.assetCode} ${asset.name} ${asset.type} ${asset.brand} ${asset.model}`,
      }));
  }, [assets]);

  const requesterOptions = useMemo(() => {
    const byId = new Map<string, { id: string; label: string; detail?: string; searchText: string }>();
    for (const row of requests) {
      if (byId.has(row.requestedById)) continue;
      byId.set(row.requestedById, {
        id: row.requestedById,
        label: formatStaffCardName(row.requestedBy),
        detail: row.requestedBy.employeeId
          ? `ID ${row.requestedBy.employeeId}`
          : row.requestedBy.email,
        searchText: `${row.requestedBy.fullName} ${row.requestedBy.email} ${row.requestedBy.employeeId ?? ""}`,
      });
    }
    return Array.from(byId.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [requests]);

  const filteredAssets = useMemo(() => {
    return assets.filter((asset) => {
      if (status !== "ALL" && asset.status !== status) return false;
      if (type !== "ALL" && asset.type !== type) return false;
      if (departmentId !== "ALL" && asset.currentDepartmentId !== departmentId) return false;
      if (employeeId !== "ALL") {
        const assignee = currentAssignee(asset);
        if (!assignee?.userId || assignee.userId !== employeeId) return false;
      }
      return true;
    });
  }, [assets, departmentId, employeeId, status, type]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((row) => {
      if (status === "ACTIVE" && row.returnedAt) return false;
      if (type !== "ALL") {
        const asset = assets.find((item) => item.id === row.assetId);
        if (asset?.type !== type) return false;
      }
      if (employeeId !== "ALL" && row.userId !== employeeId) return false;
      return true;
    });
  }, [assignments, assets, employeeId, status, type]);

  const filteredRepairs = useMemo(() => {
    return repairs.filter((row) => {
      if (status !== "ALL" && row.status !== status) return false;
      if (assetId !== "ALL" && row.assetId !== assetId) return false;
      return true;
    });
  }, [assetId, repairs, status]);

  const filteredRequests = useMemo(() => {
    return requests.filter((row) => {
      if (status !== "ALL" && row.status !== status) return false;
      if (requestedById !== "ALL" && row.requestedById !== requestedById) return false;
      return true;
    });
  }, [requestedById, requests, status]);

  const pdfPreview = useMemo(() => {
    const categorySlug = isAdmin ? "non-it" : "it";
    const employeeLabel =
      employeeId === "ALL"
        ? "All employees"
        : (employeeOptions.find((option) => option.id === employeeId)?.label ?? "—");
    const departmentName =
      departmentId === "ALL"
        ? null
        : (departmentsQuery.data?.find((department) => department.id === departmentId)?.name ??
          null);
    const assetOption = assetOptions.find((option) => option.id === assetId);
    const assetLabel = assetId === "ALL" ? "All assets" : (assetOption?.label ?? "—");
    const assetCodeContext =
      assetId === "ALL"
        ? null
        : (assets.find((asset) => asset.id === assetId)?.assetCode ?? assetOption?.label ?? null);
    const requesterLabel =
      requestedById === "ALL"
        ? "All"
        : (requesterOptions.find((option) => option.id === requestedById)?.label ?? "—");
    const employeeContext = employeeId === "ALL" ? null : employeeLabel;
    const typeContext = type === "ALL" ? null : type;
    const statusContext =
      status === "ALL" || status === "ACTIVE" ? null : String(status).toLowerCase().replace(/_/g, "-");

    if (kind === "register") {
      return {
        filters: [
          `Category: ${noun}`,
          `Status: ${status === "ALL" ? "All" : ASSET_STATUS_LABELS[status as AssetStatus]}`,
          `Type: ${type === "ALL" ? "All" : type}`,
          `Department: ${departmentName ?? "All"}`,
          `Employee: ${employeeLabel}`,
        ],
        columns: ["Code", "Name", "Type", "Serial", "Assigned to", "Status", "Condition"],
        rows: filteredAssets.map((asset) => [
          asset.assetCode,
          asset.name,
          asset.type,
          asset.serialNumber,
          assignmentLabel(currentAssignee(asset)),
          ASSET_STATUS_LABELS[asset.status],
          ASSET_CONDITION_LABELS[asset.condition],
        ]),
        filename: [
          "scot",
          categorySlug,
          "asset-register",
          employeeContext,
          departmentName,
          typeContext,
          statusContext,
        ],
      };
    }
    if (kind === "assignments") {
      return {
        filters: [
          `Category: ${noun}`,
          status === "ACTIVE" ? "Current assignments only" : "All assignment history",
          `Type: ${type === "ALL" ? "All" : type}`,
          `Employee: ${employeeLabel}`,
        ],
        columns: ["Code", "Asset", "Assigned to", "Issued", "Returned", "Type"],
        rows: filteredAssignments.map((row) => [
          row.asset?.assetCode ?? "—",
          row.asset?.name ?? "—",
          assignmentLabel(row),
          formatAssetDateTime(row.assignedAt),
          row.returnedAt ? formatAssetDateTime(row.returnedAt) : "Current",
          row.isTemporary ? "Temporary" : "Standard",
        ]),
        filename: [
          "scot",
          categorySlug,
          "assignment-summary",
          employeeContext,
          typeContext,
          status === "ACTIVE" ? "active" : null,
        ],
      };
    }
    if (kind === "repairs") {
      return {
        filters: [
          `Category: ${noun}`,
          `Status: ${status === "ALL" ? "All" : REPAIR_STATUS_LABELS[status as RepairStatus]}`,
          `Asset: ${assetLabel}`,
        ],
        columns: ["Asset", "Fault", "Type", "Status", "Opened", "Ticket"],
        rows: filteredRepairs.map((row) => [
          row.asset?.assetCode ?? "—",
          row.faultDescription,
          row.repairType === "INTERNAL" ? "Internal" : "External",
          REPAIR_STATUS_LABELS[row.status],
          formatAssetDate(row.createdAt),
          row.linkedTicket?.ticketNo ?? "—",
        ]),
        filename: ["scot", "it", "repair-history", assetCodeContext, statusContext],
      };
    }
    return {
      filters: [
        `Status: ${status === "ALL" ? "All" : PROCUREMENT_STATUS_LABELS[status as ProcurementStatus]}`,
        `Requested by: ${requesterLabel}`,
      ],
      columns: ["Title", "Qty", "Requested by", "Status", "Selected quote", "Ticket"],
      rows: filteredRequests.map((row) => {
        const selected = row.quotations.find((quote) => quote.isSelected);
        return [
          row.title,
          String(row.quantity),
          formatStaffCardName(row.requestedBy),
          PROCUREMENT_STATUS_LABELS[row.status],
          selected ? `${selected.supplierName} · ${formatMoney(selected.amount)}` : "—",
          row.linkedTicket?.ticketNo ?? "—",
        ];
      }),
      filename: [
        "scot",
        "procurement-status",
        requestedById === "ALL" ? null : requesterLabel,
        statusContext,
      ],
    };
  }, [
    assets,
    assetId,
    assetOptions,
    departmentId,
    departmentsQuery.data,
    employeeId,
    employeeOptions,
    filteredAssets,
    filteredAssignments,
    filteredRepairs,
    filteredRequests,
    isAdmin,
    kind,
    noun,
    requestedById,
    requesterOptions,
    status,
    type,
  ]);

  const loading =
    assetsQuery.isLoading ||
    assignmentsQuery.isLoading ||
    repairsQuery.isLoading ||
    procurementQuery.isLoading;

  const rowCount =
    kind === "register"
      ? filteredAssets.length
      : kind === "assignments"
        ? filteredAssignments.length
        : kind === "repairs"
          ? filteredRepairs.length
          : filteredRequests.length;

  const exportPdf = async () => {
    setExporting(true);
    try {
      await downloadAssetReportPdf({
        title,
        filename: pdfPreview.filename,
        filters: pdfPreview.filters,
        columns: pdfPreview.columns,
        rows: pdfPreview.rows,
        logoUrl: settingsQuery.data?.campusLogoUrl,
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
      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              <ClipboardList className="size-4 text-steel dark:text-primary" />
              Asset documents
            </h2>
            <p className="mt-1 font-sans text-xs text-slate-500">
              Generate Handover, Return, or Clearance PDFs. Document numbers use AH / AR / AC prefixes.
            </p>
          </div>
        </div>
        <div className="mt-4 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 p-1 dark:border-border dark:bg-muted/40">
          {(
            [
              { id: "HANDOVER" as const, label: "Handover", icon: FileOutput },
              { id: "RETURN" as const, label: "Return", icon: RotateCcw },
              { id: "CLEARANCE" as const, label: "Clearance", icon: FileCheck2 },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!actorUserId}
              onClick={() => setDocumentKind(item.id)}
              className="btn-outline inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border-transparent bg-card px-3 text-xs font-medium shadow-sm hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:bg-card"
            >
              <item.icon className="size-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
        {kinds.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              setKind(option);
              setStatus("ALL");
              setType("ALL");
              setDepartmentId("ALL");
              setEmployeeId("ALL");
              setAssetId("ALL");
              setRequestedById("ALL");
            }}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              kind === option
                ? "bg-card text-slate-900 shadow-sm dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {KIND_LABELS[option]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {kind === "register" && (
          <>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={field}
              aria-label="Status"
            >
              <option value="ALL">All statuses</option>
              {ASSET_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ASSET_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className={field}
              aria-label="Asset type"
            >
              <option value="ALL">All types</option>
              {typeOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <select
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              disabled={departmentsQuery.isLoading}
              className={field}
              aria-label="Department"
            >
              <option value="ALL">All departments</option>
              {(departmentsQuery.data ?? [])
                .filter((department) => department.isActive)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
            </select>
            <SearchableReportFilter
              options={employeeOptions}
              value={employeeId}
              onChange={setEmployeeId}
              allLabel="All employees"
              placeholder="Search employee…"
              emptyText="No employees found."
              loading={usersQuery.isLoading}
            />
          </>
        )}
        {kind === "assignments" && (
          <>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={field}
              aria-label="Assignment filter"
            >
              <option value="ALL">All history</option>
              <option value="ACTIVE">Current only</option>
            </select>
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className={field}
              aria-label="Asset type"
            >
              <option value="ALL">All types</option>
              {typeOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <SearchableReportFilter
              options={employeeOptions}
              value={employeeId}
              onChange={setEmployeeId}
              allLabel="All employees"
              placeholder="Search employee…"
              emptyText="No employees found."
              loading={usersQuery.isLoading}
            />
          </>
        )}
        {kind === "repairs" && (
          <>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={field}
              aria-label="Repair status"
            >
              <option value="ALL">All statuses</option>
              {REPAIR_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {REPAIR_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
            <SearchableReportFilter
              options={assetOptions}
              value={assetId}
              onChange={setAssetId}
              allLabel="All assets"
              placeholder="Search asset…"
              emptyText="No assets found."
              loading={assetsQuery.isLoading}
            />
          </>
        )}
        {kind === "procurement" && (
          <>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={field}
              aria-label="Procurement status"
            >
              <option value="ALL">All statuses</option>
              {Object.entries(PROCUREMENT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <SearchableReportFilter
              options={requesterOptions}
              value={requestedById}
              onChange={setRequestedById}
              allLabel="All"
              placeholder="Search requester…"
              emptyText="No requesters found."
              loading={procurementQuery.isLoading}
            />
          </>
        )}
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <button
            type="button"
            disabled={loading}
            onClick={() => setExportExcelOpen(true)}
            className="btn-outline inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
          >
            <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            Export Excel
          </button>
          <button
            type="button"
            disabled={loading || exporting}
            onClick={() => void exportPdf()}
            className="btn-primary inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="size-3.5" />
            {exporting ? "Preparing PDF…" : "Download PDF"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <p className="mt-0.5 font-sans text-xs text-slate-500">
            {pdfPreview.filters.join(" · ")} · {rowCount} row{rowCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      ) : rowCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
          <FileText className="mx-auto size-8 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No rows for these filters
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
          <div className="overflow-x-auto">
            {kind === "register" && (
              <RegisterTable rows={filteredAssets} onOpen={openAsset} />
            )}
            {kind === "assignments" && (
              <AssignmentsTable rows={filteredAssignments} onOpen={openAsset} />
            )}
            {kind === "repairs" && (
              <RepairsTable rows={filteredRepairs} onOpen={openAsset} />
            )}
            {kind === "procurement" && <ProcurementTable rows={filteredRequests} />}
          </div>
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

      <ExportAssetsExcelDialog
        open={exportExcelOpen}
        scope={scope}
        assets={assets}
        initialType={type}
        onClose={() => setExportExcelOpen(false)}
      />

      <AssetDrawer
        asset={selectedAsset}
        onClose={() => setSelectedAssetId(null)}
        onEdit={() => {
          if (!selectedAsset) return;
          setSelectedAssetId(null);
          router.push(`${assetsPath}?edit=${selectedAsset.id}`);
        }}
        onAssign={() => {
          if (!selectedAsset) return;
          setSelectedAssetId(null);
          router.push(`${assetsPath}?assign=1&asset=${selectedAsset.id}`);
        }}
        onRepair={() => {
          if (!selectedAsset) return;
          setSelectedAssetId(null);
          router.push(`${assetsPath}?repair=1&asset=${selectedAsset.id}`);
        }}
        onLoanReplacement={
          selectedAsset?.status === "UNDER_REPAIR"
            ? () => {
                if (!selectedAsset) return;
                setSelectedAssetId(null);
                router.push(
                  `${assetsPath}?assign=1&temp=1&asset=${selectedAsset.id}`,
                );
              }
            : undefined
        }
      />
    </div>
  );
}

function RegisterTable({
  rows,
  onOpen,
}: {
  rows: Asset[];
  onOpen: (assetId: string) => void;
}) {
  return (
    <table className="min-w-[880px] w-full text-left text-sm">
      <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
        <tr>
          {["Code", "Name", "Type", "Serial", "Assigned to", "Status", "Condition"].map(
            (column) => (
              <th key={column} className="px-4 py-3 font-medium">
                {column}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-border/60">
        {rows.map((asset) => (
          <tr
            key={asset.id}
            role="button"
            tabIndex={0}
            aria-label={`Open ${asset.assetCode}`}
            onClick={() => onOpen(asset.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen(asset.id);
              }
            }}
            className={clickableRowClass}
          >
            <td className="px-4 py-3 font-mono text-xs text-slate-500">{asset.assetCode}</td>
            <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
              {asset.name}
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{asset.type}</td>
            <td className="px-4 py-3 font-mono text-xs text-slate-500">{asset.serialNumber}</td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {assignmentLabel(currentAssignee(asset))}
            </td>
            <td className="px-4 py-3">
              <AssetStatusBadge status={asset.status} />
            </td>
            <td className="px-4 py-3">
              <AssetConditionBadge condition={asset.condition} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AssignmentsTable({
  rows,
  onOpen,
}: {
  rows: AssetAssignment[];
  onOpen: (assetId: string) => void;
}) {
  return (
    <table className="min-w-[880px] w-full text-left text-sm">
      <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
        <tr>
          {["Code", "Asset", "Assigned to", "Issued", "Returned", "Type"].map((column) => (
            <th key={column} className="px-4 py-3 font-medium">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-border/60">
        {rows.map((row) => (
          <tr
            key={row.id}
            role="button"
            tabIndex={0}
            aria-label={`Open ${row.asset?.assetCode ?? "asset"}`}
            onClick={() => onOpen(row.assetId)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen(row.assetId);
              }
            }}
            className={clickableRowClass}
          >
            <td className="px-4 py-3 font-mono text-xs text-slate-500">
              {row.asset?.assetCode ?? "—"}
            </td>
            <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
              {row.asset?.name ?? "—"}
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {assignmentLabel(row)}
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {formatAssetDateTime(row.assignedAt)}
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {row.returnedAt ? formatAssetDateTime(row.returnedAt) : (
                <StatusPill status="Current" />
              )}
            </td>
            <td className="px-4 py-3">
              {row.isTemporary ? <StatusPill status="Temporary" /> : "Standard"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RepairsTable({
  rows,
  onOpen,
}: {
  rows: RepairRecord[];
  onOpen: (assetId: string) => void;
}) {
  return (
    <table className="min-w-[880px] w-full text-left text-sm">
      <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
        <tr>
          {["Asset", "Fault", "Type", "Status", "Opened", "Ticket"].map((column) => (
            <th key={column} className="px-4 py-3 font-medium">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-border/60">
        {rows.map((row) => (
          <tr
            key={row.id}
            role="button"
            tabIndex={0}
            aria-label={`Open ${row.asset?.assetCode ?? "asset"}`}
            onClick={() => onOpen(row.assetId)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen(row.assetId);
              }
            }}
            className={clickableRowClass}
          >
            <td className="px-4 py-3 font-mono text-xs text-slate-500">
              {row.asset?.assetCode ?? "—"}
            </td>
            <td className="max-w-xs px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
              <span className="line-clamp-2">{row.faultDescription}</span>
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {row.repairType === "INTERNAL" ? "Internal" : "External"}
            </td>
            <td className="px-4 py-3">
              <RepairStatusBadge status={row.status} />
            </td>
            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
              {formatAssetDate(row.createdAt)}
            </td>
            <td className="px-4 py-3 font-mono text-xs text-slate-500">
              {row.linkedTicket?.ticketNo ?? "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ProcurementTable({ rows }: { rows: ProcurementRequest[] }) {
  return (
    <table className="min-w-[880px] w-full text-left text-sm">
      <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40">
        <tr>
          {["Title", "Qty", "Requested by", "Status", "Selected quote", "Ticket"].map(
            (column) => (
              <th key={column} className="px-4 py-3 font-medium">
                {column}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-border/60">
        {rows.map((row) => {
          const selected = row.quotations.find((quote) => quote.isSelected);
          return (
            <tr key={row.id} className="transition-colors hover:bg-muted/40">
              <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                {row.title}
              </td>
              <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                {row.quantity}
              </td>
              <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                {formatStaffCardName(row.requestedBy)}
              </td>
              <td className="px-4 py-3">
                <ProcurementStatusBadge status={row.status} />
              </td>
              <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                {selected
                  ? `${selected.supplierName} · ${formatMoney(selected.amount)}`
                  : "—"}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-500">
                {row.linkedTicket?.ticketNo ?? "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
