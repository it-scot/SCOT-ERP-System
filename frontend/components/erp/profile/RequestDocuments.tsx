"use client";

import { Download, Eye, FileCheck2, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  downloadStaffRequestFile,
  useStaffRequestFiles,
} from "@/hooks/use-staff-requests";
import { downloadFromUrl, openFileInNewTab } from "@/lib/profile";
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
  const filesQuery = useStaffRequestFiles(
    userId,
    actorId ?? null,
    actorRole ?? null,
  );
  const files = filesQuery.data ?? [];
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, { fileName: string; fileUrl: string }>>(
    new Map(),
  );

  if (!actorId || !actorRole) return null;
  if (filesQuery.isLoading) {
    return <div className="mt-5 h-16 animate-pulse rounded-xl bg-muted" />;
  }
  if (filesQuery.isError) {
    return (
      <p className="mt-5 text-sm text-rose-600">
        Could not load HR request documents.
      </p>
    );
  }
  if (files.length === 0) return null;

  const openDoc = async (
    fileId: string,
    fallbackName: string,
    mode: "view" | "download",
  ) => {
    const key = `${fileId}:${mode}`;
    if (loadingKey === key) return;
    setLoadingKey(key);
    try {
      let cached = cacheRef.current.get(fileId);
      if (!cached) {
        const fetched = await downloadStaffRequestFile(
          fileId,
          actorId,
          actorRole,
        );
        cached = { fileName: fetched.fileName, fileUrl: fetched.fileUrl };
        cacheRef.current.set(fileId, cached);
      }
      if (mode === "view") {
        openFileInNewTab(cached.fileUrl, cached.fileName || fallbackName);
      } else {
        downloadFromUrl(cached.fileUrl, cached.fileName || fallbackName);
        toast.success("Download started");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not open document",
      );
    } finally {
      setLoadingKey((current) => (current === key ? null : current));
    }
  };

  return (
    <div className="mt-6 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <FileCheck2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          HR Requested Letters
        </p>
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          {files.length} document{files.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="grid gap-2.5">
        {files.map((file) => {
          const viewing = loadingKey === `${file.id}:view`;
          const downloading = loadingKey === `${file.id}:download`;
          return (
            <div
              key={file.id}
              className="flex flex-col gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-white via-white to-emerald-50/40 p-4 shadow-xs transition-shadow hover:shadow-sm sm:flex-row sm:items-center dark:border-emerald-900/50 dark:from-card dark:via-card dark:to-emerald-950/20"
            >
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#071b3c] text-[#f4b700] shadow-xs">
                <FileCheck2 className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {file.fileName}
                  </p>
                  <span className="rounded-full bg-navy/8 px-2 py-0.5 text-[10px] font-semibold text-steel dark:bg-gold/15 dark:text-gold">
                    {REQUEST_TYPE_LABELS[file.request.type]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {file.request.subject} · Issued {formatProfileDate(file.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={viewing}
                  onClick={() => void openDoc(file.id, file.fileName, "view")}
                  className="btn-outline inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
                >
                  {viewing ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                  View
                </button>
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() =>
                    void openDoc(file.id, file.fileName, "download")
                  }
                  className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
                >
                  {downloading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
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
