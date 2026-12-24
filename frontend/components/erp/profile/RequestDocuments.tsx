"use client";

import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { downloadStaffRequestFile, useStaffRequestFiles } from "@/hooks/use-staff-requests";
import { downloadFromUrl } from "@/lib/profile";
import { REQUEST_TYPE_LABELS } from "@/lib/staff-requests";
import { formatProfileDate, type Role } from "@/lib/users";

export function RequestDocuments({
  userId,
  actorId,
  actorRole,
}: {
  userId: string;
  actorId?: string | null;
  actorRole?: Role | null;
}) {
  const filesQuery = useStaffRequestFiles(userId, actorId ?? null, actorRole ?? null);
  const files = filesQuery.data ?? [];

  if (!actorId || !actorRole) return null;
  if (filesQuery.isLoading) {
    return <div className="mt-5 h-16 animate-pulse rounded-xl bg-muted" />;
  }
  if (filesQuery.isError) {
    return (
      <p className="mt-5 text-sm text-rose-600">Could not load request documents.</p>
    );
  }
  if (files.length === 0) return null;

  return (
    <div className="mt-5 space-y-2">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Request documents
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
              {REQUEST_TYPE_LABELS[file.request.type]} · {file.request.subject} ·{" "}
              {formatProfileDate(file.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                try {
                  const downloaded = await downloadStaffRequestFile(
                    file.id,
                    actorId,
                    actorRole,
                  );
                  downloadFromUrl(downloaded.fileUrl, downloaded.fileName);
                  toast.success("Download started");
                } catch (error) {
                  toast.error(
                    error instanceof Error ? error.message : "Could not download document",
                  );
                }
              })();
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
