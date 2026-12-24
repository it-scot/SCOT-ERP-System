"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Paperclip,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSettings } from "@/hooks/use-settings";
import {
  downloadStaffRequestFile,
  useCompleteStaffRequest,
  useStaffRequestInbox,
  useUploadStaffRequestDocument,
} from "@/hooks/use-staff-requests";
import { ApiError } from "@/lib/api";
import {
  DOCUMENT_ACCEPT,
  assertDocumentFile,
  withDocumentDataUrlMime,
} from "@/lib/files";
import { cvFileToDataUrl, downloadFromUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  REQUEST_TYPE_LABELS,
  type ResignationPerson,
  type StaffRequestRecord,
  type StaffRequestStatus,
  type StaffRequestType,
} from "@/lib/staff-requests";
import { formatStaffCardName, type Role } from "@/lib/users";
import { cn } from "@/lib/utils";

type FlatRequestRow = StaffRequestRecord & {
  employee: ResignationPerson;
};

const PAGE_SIZE = 15;

const STATUS_BADGE: Record<StaffRequestStatus, string> = {
  PENDING:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  COMPLETED:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
  CANCELLED:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
};

const STATUS_LABEL: Record<StaffRequestStatus, string> = {
  PENDING: "Pending",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export function HrStaffRequestInbox({
  actorUserId,
  actorRole,
}: {
  actorUserId: string;
  actorRole: Role;
}) {
  const inbox = useStaffRequestInbox(actorUserId, actorRole);
  const completeRequest = useCompleteStaffRequest();
  const upload = useUploadStaffRequestDocument();
  const { data: settings } = useSettings();
  const maxDocumentSizeMB =
    settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;

  const inputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | StaffRequestStatus>(
    "ALL",
  );
  const [typeFilter, setTypeFilter] = useState<"ALL" | StaffRequestType>("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const allRows = useMemo<FlatRequestRow[]>(() => {
    const groups = inbox.data ?? [];
    const flattened: FlatRequestRow[] = [];
    for (const group of groups) {
      for (const req of group.requests) {
        flattened.push({ ...req, employee: group.user });
      }
    }
    return flattened.sort((a, b) => {
      if (a.status === "PENDING" && b.status !== "PENDING") return -1;
      if (b.status === "PENDING" && a.status !== "PENDING") return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [inbox.data]);

  const departments = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of allRows) {
      if (row.employee.department?.id && row.employee.department.name) {
        map.set(row.employee.department.id, row.employee.department.name);
      }
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allRows]);

  const stats = useMemo(() => {
    const staffIds = new Set<string>();
    let pending = 0;
    let completed = 0;
    let awaitingFile = 0;
    let withDocs = 0;
    for (const row of allRows) {
      staffIds.add(row.employee.id);
      if (row.status === "PENDING") {
        pending += 1;
        if ((row.documents?.length ?? 0) === 0) awaitingFile += 1;
      } else if (row.status === "COMPLETED") {
        completed += 1;
      }
      if ((row.documents?.length ?? 0) > 0) withDocs += 1;
    }
    return {
      total: allRows.length,
      staffCount: staffIds.size,
      pending,
      completed,
      awaitingFile,
      withDocs,
    };
  }, [allRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && row.type !== typeFilter) return false;
      if (deptFilter !== "ALL" && row.employee.department?.id !== deptFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        formatStaffCardName(row.employee),
        row.employee.employeeId ?? "",
        row.employee.department?.name ?? "",
        row.employee.designation ?? "",
        REQUEST_TYPE_LABELS[row.type],
        row.subject,
        row.addressedTo,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allRows, deptFilter, search, statusFilter, typeFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const selected = useMemo(
    () => (selectedId ? allRows.find((row) => row.id === selectedId) ?? null : null),
    [allRows, selectedId],
  );

  const hasFilters =
    Boolean(search.trim()) ||
    statusFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    deptFilter !== "ALL";

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setDeptFilter("ALL");
    setPage(1);
  };

  const triggerUpload = (requestId: string) => {
    uploadTargetRef.current = requestId;
    inputRef.current?.click();
  };

  const handleComplete = async (requestId: string) => {
    setCompletingId(requestId);
    try {
      await completeRequest.mutateAsync({
        id: requestId,
        actorUserId,
        actorRole,
      });
    } catch {
      // toast handled by mutation
    } finally {
      setCompletingId((current) => (current === requestId ? null : current));
    }
  };

  const handleDownload = async (fileId: string) => {
    setDownloadingId(fileId);
    try {
      const file = await downloadStaffRequestFile(fileId, actorUserId, actorRole);
      downloadFromUrl(file.fileUrl, file.fileName);
      toast.success("Download started");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not download document",
      );
    } finally {
      setDownloadingId((current) => (current === fileId ? null : current));
    }
  };

  return (
    <section className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept={DOCUMENT_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          const requestId = uploadTargetRef.current;
          uploadTargetRef.current = null;
          if (!file || !requestId) return;
          void (async () => {
            setUploadingId(requestId);
            try {
              assertDocumentFile(file, maxDocumentSizeMB);
              const fileUrl = withDocumentDataUrlMime(
                await cvFileToDataUrl(file),
                file.name,
              );
              await upload.mutateAsync({
                id: requestId,
                actorUserId,
                actorRole,
                fileUrl,
                fileName: file.name,
              });
            } catch (error) {
              if (error instanceof ApiError) return;
              toast.error(
                error instanceof Error
                  ? error.message
                  : "Could not upload document",
              );
            } finally {
              setUploadingId((current) =>
                current === requestId ? null : current,
              );
            }
          })();
        }}
      />

      {/* Executive KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Requests"
          value={stats.total}
          sub={`${stats.staffCount} employee${stats.staffCount === 1 ? "" : "s"}`}
          icon={FileText}
          active={statusFilter === "ALL"}
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
        />
        <KpiCard
          label="Pending Action"
          value={stats.pending}
          sub={`${stats.awaitingFile} awaiting letter upload`}
          icon={Clock3}
          tone="amber"
          active={statusFilter === "PENDING"}
          onClick={() => {
            setStatusFilter("PENDING");
            setPage(1);
          }}
        />
        <KpiCard
          label="Completed"
          value={stats.completed}
          sub="Marked fulfilled by HR"
          icon={CheckCircle2}
          tone="emerald"
          active={statusFilter === "COMPLETED"}
          onClick={() => {
            setStatusFilter("COMPLETED");
            setPage(1);
          }}
        />
        <KpiCard
          label="Letters Uploaded"
          value={stats.withDocs}
          sub={`Out of ${stats.total} total requests`}
          icon={FileCheck2}
          tone="steel"
        />
      </div>

      {/* Main Inbox Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-sans text-base font-bold text-slate-900 dark:text-slate-100">
              Employee Letter Requests
            </h2>
            <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
              Click any request to inspect full details, upload the signed letter, or mark it completed.
            </p>
          </div>
          <p className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
            Showing {filtered.length} of {allRows.length}
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search employee, Staff ID, department, subject, or recipient…"
              className="h-9 pl-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as "ALL" | StaffRequestStatus);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={typeFilter}
              onValueChange={(value) => {
                setTypeFilter(value as "ALL" | StaffRequestType);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue placeholder="Request type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All letter types</SelectItem>
                <SelectItem value="SERVICE_LETTER">Service Letter</SelectItem>
                <SelectItem value="SERVICE_CONFIRMATION">
                  Service Confirmation
                </SelectItem>
                <SelectItem value="SALARY_CONFIRMATION">
                  Salary Confirmation
                </SelectItem>
                <SelectItem value="OTHER">Other Request</SelectItem>
              </SelectContent>
            </Select>

            {departments.length > 0 && (
              <Select
                value={deptFilter}
                onValueChange={(value) => {
                  setDeptFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-44 text-xs">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All departments</SelectItem>
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
              >
                <X className="size-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {inbox.isLoading ? (
          <div className="mt-4 space-y-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : inbox.isError ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            Could not load employee requests.
          </p>
        ) : filtered.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-6 py-10 text-center dark:border-border">
            <FileText className="mx-auto size-7 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              {hasFilters ? "No requests match these filters" : "No letter requests yet"}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-outline mt-3 h-8 cursor-pointer rounded-lg px-3 text-xs font-medium"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Scannable Data Table */}
            <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200/80 dark:border-border md:block">
              <div className="overflow-x-auto">
                <table className="min-w-[820px] w-full text-left">
                  <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
                    <tr>
                      <th className="px-3.5 py-2.5">Employee</th>
                      <th className="px-3.5 py-2.5">Request &amp; Subject</th>
                      <th className="px-3.5 py-2.5">Submitted</th>
                      <th className="px-3.5 py-2.5">Files</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs dark:divide-border/70">
                    {pageRows.map((row) => {
                      const docCount = row.documents?.length ?? 0;
                      const isRowUploading = uploadingId === row.id;
                      const isRowCompleting = completingId === row.id;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedId(row.id)}
                          className="cursor-pointer transition-colors hover:bg-muted/50"
                        >
                          <td className="px-3.5 py-2.5 align-middle">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatStaffCardName(row.employee)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {row.employee.employeeId
                                ? `ID ${row.employee.employeeId}`
                                : "No ID"}
                              {row.employee.department?.name
                                ? ` · ${row.employee.department.name}`
                                : ""}
                            </p>
                          </td>
                          <td className="max-w-xs px-3.5 py-2.5 align-middle">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              {REQUEST_TYPE_LABELS[row.type]}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {row.subject}
                              {row.addressedTo ? ` · To: ${row.addressedTo}` : ""}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-middle text-slate-600 dark:text-slate-300">
                            {new Date(row.createdAt).toLocaleDateString("en-LK", {
                              dateStyle: "medium",
                            })}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                            {docCount > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-navy/8 px-2 py-0.5 text-[11px] font-medium text-steel dark:bg-primary/15 dark:text-primary">
                                <Paperclip className="size-3" />
                                {docCount} file{docCount === 1 ? "" : "s"}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                None
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                            <span
                              className={cn(
                                "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                STATUS_BADGE[row.status],
                              )}
                            >
                              {STATUS_LABEL[row.status]}
                            </span>
                          </td>
                          <td
                            className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isRowUploading}
                                onClick={() => triggerUpload(row.id)}
                                title="Upload letter PDF/DOCX"
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium disabled:opacity-50"
                              >
                                {isRowUploading ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Upload className="size-3.5" />
                                )}
                                Upload
                              </button>
                              {row.status === "PENDING" && (
                                <WriteButton
                                  pending={isRowCompleting}
                                  className="btn-primary h-8 rounded-lg px-2.5 text-[11px] font-medium"
                                  onClick={() => handleComplete(row.id)}
                                >
                                  Complete
                                </WriteButton>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedId(row.id)}
                                className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium"
                              >
                                <Eye className="size-3.5" />
                                View
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Compact Cards */}
            <ul className="mt-4 space-y-2.5 md:hidden">
              {pageRows.map((row) => {
                const docCount = row.documents?.length ?? 0;
                return (
                  <li
                    key={row.id}
                    onClick={() => setSelectedId(row.id)}
                    className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatStaffCardName(row.employee)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {REQUEST_TYPE_LABELS[row.type]} ·{" "}
                          {row.employee.department?.name ?? "No department"}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                          STATUS_BADGE[row.status],
                        )}
                      >
                        {STATUS_LABEL[row.status]}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs text-slate-600 dark:text-slate-300">
                      {row.subject}
                    </p>
                    <div
                      className="mt-2.5 flex flex-wrap items-center justify-between gap-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <span className="text-[11px] text-slate-500">
                        {docCount} file{docCount === 1 ? "" : "s"}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={uploadingId === row.id}
                          onClick={() => triggerUpload(row.id)}
                          className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                        >
                          <Upload className="size-3.5" />
                          Upload
                        </button>
                        {row.status === "PENDING" && (
                          <WriteButton
                            pending={completingId === row.id}
                            className="btn-primary h-8 rounded-lg px-2.5 text-xs font-medium"
                            onClick={() => handleComplete(row.id)}
                          >
                            Complete
                          </WriteButton>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Pagination */}
            {pageCount > 1 && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-border">
                <span>
                  Page {safePage} of {pageCount} ({filtered.length} requests)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= pageCount}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Request Detail Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{REQUEST_TYPE_LABELS[selected.type]}</DialogTitle>
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      STATUS_BADGE[selected.status],
                    )}
                  >
                    {STATUS_LABEL[selected.status]}
                  </span>
                </div>
                <DialogDescription>
                  {formatStaffCardName(selected.employee)} ·{" "}
                  {selected.employee.employeeId
                    ? `ID ${selected.employee.employeeId}`
                    : "No staff ID"}{" "}
                  · {selected.employee.department?.name ?? "No department"} ·{" "}
                  {selected.employee.designation ?? "No designation"}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <dl className="grid gap-3 rounded-xl border border-slate-200/80 bg-muted/30 p-4 sm:grid-cols-2 dark:border-border">
                  <Detail label="Addressed To" value={selected.addressedTo} />
                  <Detail
                    label="Submitted"
                    value={new Date(selected.createdAt).toLocaleString("en-LK", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  />
                  <Detail
                    label="Subject"
                    value={selected.subject}
                    className="sm:col-span-2"
                  />
                  <Detail
                    label="Purpose"
                    value={selected.purpose}
                    className="sm:col-span-2"
                  />
                  <Detail
                    label="Additional Information"
                    value={selected.additionalInfo?.trim() || "None"}
                    className="sm:col-span-2"
                  />
                </dl>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Uploaded Documents ({selected.documents?.length ?? 0})
                  </p>
                  {(selected.documents?.length ?? 0) === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-border">
                      No letter uploaded yet. Use &ldquo;Upload document&rdquo; below to attach the signed PDF or DOCX.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.documents?.map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 dark:border-border"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                              {file.fileName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Uploaded{" "}
                              {new Date(file.createdAt).toLocaleString("en-LK", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={downloadingId === file.id}
                            onClick={() => void handleDownload(file.id)}
                            className="btn-outline inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium disabled:opacity-50"
                          >
                            {downloadingId === file.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Download className="size-3.5" />
                            )}
                            Download
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <DialogFooter className="gap-2">
                <button
                  type="button"
                  disabled={uploadingId === selected.id}
                  onClick={() => triggerUpload(selected.id)}
                  className="btn-outline inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
                >
                  {uploadingId === selected.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Upload className="size-4" />
                  )}
                  {uploadingId === selected.id ? "Uploading…" : "Upload document"}
                </button>
                {selected.status === "PENDING" && (
                  <WriteButton
                    pending={completingId === selected.id}
                    className="btn-primary h-10 rounded-lg px-4 text-sm font-semibold"
                    onClick={() => handleComplete(selected.id)}
                  >
                    Mark completed
                  </WriteButton>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "navy",
  active,
  onClick,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof FileText;
  tone?: "navy" | "amber" | "emerald" | "steel";
  active?: boolean;
  onClick?: () => void;
}) {
  const iconTone =
    tone === "amber"
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
        : tone === "steel"
          ? "bg-blue-50 text-steel dark:bg-blue-950/50 dark:text-primary"
          : "bg-navy/8 text-navy dark:bg-gold/15 dark:text-gold";
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex items-center justify-between gap-3 rounded-2xl border bg-white/90 p-3.5 text-left shadow-sm transition-all dark:bg-card/90",
        onClick && "cursor-pointer hover:shadow-md",
        active
          ? "border-navy ring-1 ring-navy/25 dark:border-gold dark:ring-gold/30"
          : "border-slate-200/80 dark:border-border",
      )}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-sans text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {value}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          {sub}
        </p>
      </div>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", iconTone)}>
        <Icon className="size-5" />
      </span>
    </Wrapper>
  );
}

function Detail({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="font-sans text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200">
        {value}
      </dd>
    </div>
  );
}
