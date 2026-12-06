"use client";

import { Copy, ExternalLink, Upload } from "lucide-react";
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
import { useDesignations } from "@/hooks/use-designations";
import { useDepartments } from "@/hooks/use-departments";
import { useImportStaff, useUsers } from "@/hooks/use-users";
import { ApiError } from "@/lib/api";
import type { Role } from "@/lib/users";
import {
  previewStaffImportFile,
  type StaffImportPreviewError,
  type StaffImportPreviewRow,
} from "@/lib/staff-import";
import { cn } from "@/lib/utils";

const TEMPLATE_SHEET_URL = process.env.NEXT_PUBLIC_STAFF_TEMPLATE_SHEET_URL ?? "";
const FORM_URL = process.env.NEXT_PUBLIC_STAFF_FORM_URL ?? "";
const FORM_SHEET_URL = process.env.NEXT_PUBLIC_STAFF_FORM_SHEET_URL ?? "";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actorRole: Role;
};

function isSupportedImportFile(name: string) {
  const lower = name.toLowerCase();
  return lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv");
}

function openEnvUrl(url: string, missingMessage: string) {
  const trimmed = url.trim();
  if (!trimmed) {
    toast.error(missingMessage);
    return;
  }
  window.open(trimmed, "_blank", "noopener,noreferrer");
}

async function copyEnvUrl(url: string, missingMessage: string, successMessage: string) {
  const trimmed = url.trim();
  if (!trimmed) {
    toast.error(missingMessage);
    return;
  }
  try {
    await navigator.clipboard.writeText(trimmed);
    toast.success(successMessage);
  } catch {
    toast.error("Could not copy to clipboard");
  }
}

export function StaffImportDialog({ open, onOpenChange, actorRole }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: departments = [] } = useDepartments();
  const { data: designations = [] } = useDesignations();
  const usersQuery = useUsers();
  const importStaff = useImportStaff();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<StaffImportPreviewRow[]>([]);
  const [errors, setErrors] = useState<StaffImportPreviewError[]>([]);
  const [serverErrors, setServerErrors] = useState<StaffImportPreviewError[]>([]);
  const [parsing, setParsing] = useState(false);

  const existingEmails = useMemo(
    () =>
      new Set((usersQuery.data ?? []).map((user) => user.email.trim().toLowerCase())),
    [usersQuery.data],
  );
  const existingEmployeeIds = useMemo(
    () =>
      new Set(
        (usersQuery.data ?? [])
          .map((user) => user.employeeId?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    [usersQuery.data],
  );

  const reset = () => {
    setFile(null);
    setRows([]);
    setErrors([]);
    setServerErrors([]);
    setParsing(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const onFileSelected = async (selected: File | null) => {
    setServerErrors([]);
    if (!selected) {
      reset();
      return;
    }
    if (!isSupportedImportFile(selected.name)) {
      toast.error("Please choose an .xlsx or .csv file");
      reset();
      return;
    }
    setParsing(true);
    try {
      const preview = await previewStaffImportFile(selected, {
        departmentNames: departments.map((d) => d.name),
        designationNames: designations.map((d) => d.name),
        existingEmails,
        existingEmployeeIds,
      });
      setFile(selected);
      setRows(preview.rows);
      setErrors(preview.errors);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read import file");
      reset();
    } finally {
      setParsing(false);
    }
  };

  const allErrors = [...errors, ...serverErrors];
  const hasErrors = allErrors.length > 0;
  const canImport = Boolean(file) && rows.length > 0 && !hasErrors && !parsing;

  const confirmImport = async () => {
    if (!file || !canImport) return;
    try {
      const result = await importStaff.mutateAsync({ file, actorRole });
      toast.success(
        result.imported === 1
          ? "Imported 1 staff member"
          : `Imported ${result.imported} staff members`,
      );
      handleClose(false);
    } catch (error) {
      if (error instanceof ApiError && Array.isArray(error.errors)) {
        const list = error.errors as StaffImportPreviewError[];
        setServerErrors(list);
        toast.error(error.message || "Import validation failed");
        return;
      }
      toast.error(error instanceof Error ? error.message : "Import failed");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90vh] sm:max-w-4xl">
        <DialogHeader className="border-b border-slate-200/80 px-6 py-4 dark:border-border">
          <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Import Staff
          </DialogTitle>
          <DialogDescription className="font-sans text-sm text-slate-500 dark:text-slate-400">
            Open the template or form sheet, fill / collect data, download as Excel
            (.xlsx), then upload here. One error rejects the whole import.
          </DialogDescription>
        </DialogHeader>

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() =>
                  openEnvUrl(
                    TEMPLATE_SHEET_URL,
                    "Staff template sheet URL is not configured",
                  )
                }
                className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <ExternalLink className="size-3.5" />
                Open Template
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyEnvUrl(
                    FORM_URL,
                    "Staff form URL is not configured",
                    "Form link copied",
                  )
                }
                className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Copy className="size-3.5" />
                Copy Form Link
              </button>
              <button
                type="button"
                onClick={() =>
                  openEnvUrl(
                    FORM_SHEET_URL,
                    "Staff form sheet URL is not configured",
                  )
                }
                className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <ExternalLink className="size-3.5" />
                Open Form Sheet
              </button>
              <div className="flex items-center gap-2 sm:ml-auto">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="hidden"
                  onChange={(event) => {
                    void onFileSelected(event.target.files?.[0] ?? null);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <Upload className="size-3.5" />
                  {parsing ? "Reading…" : "Choose file"}
                </button>
              </div>
            </div>
          </div>

          {file && (
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              File: <span className="font-medium text-slate-700 dark:text-slate-300">{file.name}</span>
              {" · "}
              {rows.length} row{rows.length === 1 ? "" : "s"}
              {hasErrors ? ` · ${allErrors.length} error${allErrors.length === 1 ? "" : "s"}` : ""}
            </p>
          )}

          {hasErrors && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 dark:border-rose-900 dark:bg-rose-950/40">
              <p className="mb-1 font-sans text-xs font-semibold text-rose-700 dark:text-rose-300">
                Fix these errors before importing
              </p>
              <ul className="custom-scrollbar max-h-32 space-y-1 overflow-y-auto font-sans text-xs text-rose-700 dark:text-rose-300">
                {allErrors.slice(0, 40).map((error, index) => (
                  <li key={`${error.row}-${error.field ?? ""}-${index}`}>
                    {error.row > 0 ? `Row ${error.row}` : "File"}
                    {error.field ? ` · ${error.field}` : ""}: {error.message}
                  </li>
                ))}
                {allErrors.length > 40 && (
                  <li>…and {allErrors.length - 40} more</li>
                )}
              </ul>
            </div>
          )}

          {rows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-border">
              <div className="custom-scrollbar max-h-72 overflow-auto">
                <table className="w-full min-w-[44rem] border-collapse font-sans text-sm text-slate-700 dark:text-slate-300">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-muted">
                    <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Full name</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Department</th>
                      <th className="px-3 py-2 font-medium">Role</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Gender</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const bad = row.errors.length > 0;
                      return (
                        <tr
                          key={row.row}
                          className={cn(
                            "border-t border-slate-200/80 dark:border-border",
                            bad
                              ? "bg-rose-50/80 dark:bg-rose-950/30"
                              : "bg-white dark:bg-card",
                          )}
                        >
                          <td className="px-3 py-2 text-xs">{row.row}</td>
                          <td className="px-3 py-2">
                            {row.fullName ||
                              [row.firstName, row.lastName].filter(Boolean).join(" ") ||
                              "—"}
                          </td>
                          <td className="px-3 py-2">{row.email || "—"}</td>
                          <td className="px-3 py-2">{row.department || "—"}</td>
                          <td className="px-3 py-2">{row.role || "—"}</td>
                          <td className="px-3 py-2">{row.employmentStatus || "—"}</td>
                          <td className="px-3 py-2">{row.gender || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!file && (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center font-sans text-sm text-slate-500 dark:border-border dark:text-slate-400">
              Open the template or form sheet, fill / collect data, download as Excel
              (.xlsx), then upload here.
            </p>
          )}
        </div>

        <DialogFooter className="border-t border-slate-200/80 px-6 py-4 dark:border-border">
          <button
            type="button"
            onClick={() => handleClose(false)}
            className="btn-outline h-9 rounded-lg px-3 text-sm cursor-pointer"
          >
            Cancel
          </button>
          <WriteButton
            type="button"
            pending={importStaff.isPending}
            disabled={!canImport}
            onClick={() => confirmImport()}
            className="btn-primary h-9 rounded-lg px-3 text-sm disabled:opacity-40 cursor-pointer"
          >
            {importStaff.isPending ? "Importing…" : "Confirm import"}
          </WriteButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
