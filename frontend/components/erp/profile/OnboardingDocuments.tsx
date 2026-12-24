"use client";

import { Download, Eye, FileText } from "lucide-react";
import { toast } from "sonner";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
import { DOCUMENT_KIND_LABELS } from "@/lib/onboarding";
import { formatProfileDate, type EmployeeDocument } from "@/lib/users";

export function OnboardingDocuments({
  documents,
  excludeCv = false,
}: {
  documents?: EmployeeDocument[] | null;
  excludeCv?: boolean;
}) {
  const files = (documents ?? []).filter((file) =>
    excludeCv ? file.kind !== "CV" : true,
  );
  if (files.length === 0) return null;

  return (
    <div className="mt-5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Joining &amp; Onboarding Documents
        </p>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {files.length} file{files.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="grid gap-2.5">
        {files.map((file) => {
          const canAccess =
            file.fileUrl.startsWith("data:") || file.fileUrl.startsWith("http");
          return (
            <div
              key={file.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-muted/40 p-3.5 sm:flex-row sm:items-center dark:border-border"
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700]">
                <FileText className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {DOCUMENT_KIND_LABELS[file.kind]}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {file.fileName}
                  {file.createdAt ? ` · Uploaded ${formatProfileDate(file.createdAt)}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (canAccess) {
                      openFileInNewTab(file.fileUrl, file.fileName);
                      return;
                    }
                    toast.error("File is not available to view");
                  }}
                  className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
                >
                  <Eye className="size-3.5" />
                  View
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (canAccess) {
                      downloadFromUrl(file.fileUrl, file.fileName);
                      toast.success("Download started");
                      return;
                    }
                    toast.error("File is not available to download");
                  }}
                  className="btn-outline inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
                >
                  <Download className="size-3.5" />
                  Download
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
