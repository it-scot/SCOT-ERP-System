"use client";

import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { downloadFromUrl } from "@/lib/profile";
import { DOCUMENT_KIND_LABELS } from "@/lib/onboarding";
import type { EmployeeDocument } from "@/lib/users";

export function OnboardingDocuments({ documents }: { documents?: EmployeeDocument[] | null }) {
  const files = documents ?? [];
  if (files.length === 0) return null;

  return (
    <div className="mt-5 space-y-2">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Joining documents
      </p>
      {files.map((file) => (
        <div
          key={file.id}
          className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-muted/40 p-4 sm:flex-row sm:items-center dark:border-border"
        >
          <div className="grid size-11 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700]">
            <FileText className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {file.fileName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {DOCUMENT_KIND_LABELS[file.kind]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (file.fileUrl.startsWith("data:") || file.fileUrl.startsWith("http")) {
                downloadFromUrl(file.fileUrl, file.fileName);
                toast.success("Download started");
                return;
              }
              toast.error("File is not available to download");
            }}
            className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
          >
            <Download className="size-3.5" />
            Download
          </button>
        </div>
      ))}
    </div>
  );
}
