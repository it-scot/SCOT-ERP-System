"use client";

import { Download, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { WriteButton } from "@/components/erp/WriteButton";
import { useSettings } from "@/hooks/use-settings";
import {
  downloadStaffRequestFile,
  useCompleteStaffRequest,
  useStaffRequestInbox,
  useUploadStaffRequestDocument,
} from "@/hooks/use-staff-requests";
import { DOCUMENT_ACCEPT, assertDocumentFile, withDocumentDataUrlMime } from "@/lib/files";
import { cvFileToDataUrl, downloadFromUrl } from "@/lib/profile";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  REQUEST_TYPE_LABELS,
  type StaffRequestInboxGroup,
  type StaffRequestRecord,
} from "@/lib/staff-requests";
import { formatStaffCardName } from "@/lib/users";
import type { Role } from "@/lib/users";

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
  const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? DEFAULT_SETTINGS.maxDocumentSizeMB;
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<string | null>(null);

  const download = async (id: string) => {
    try {
      const file = await downloadStaffRequestFile(id, actorUserId, actorRole);
      downloadFromUrl(file.fileUrl, file.fileName);
      toast.success("Download started");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download document");
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 dark:border-border dark:bg-card/90">
      <h2 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
        Employee requests
      </h2>
      <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
        Letter requests are grouped by employee. Upload the completed file against each request.
      </p>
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
              toast.error(error instanceof Error ? error.message : "Could not upload document");
            }
          })();
        }}
      />
      {inbox.isLoading ? (
        <div className="mt-3 h-20 animate-pulse rounded-xl bg-muted" />
      ) : inbox.isError ? (
        <p className="mt-3 text-sm text-rose-600">Could not load employee requests.</p>
      ) : (inbox.data?.length ?? 0) === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No letter requests.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {inbox.data?.map((group) => (
            <EmployeeRequestGroup
              key={group.user.id}
              group={group}
              completePending={completeRequest.isPending}
              uploadPending={upload.isPending}
              onComplete={async (id) => {
                try {
                  await completeRequest.mutateAsync({
                    id,
                    actorUserId,
                    actorRole,
                  });
                } catch {
                  // toast already shown
                }
              }}
              onUpload={(id) => {
                uploadTargetRef.current = id;
                inputRef.current?.click();
              }}
              onDownload={download}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function EmployeeRequestGroup({
  group,
  completePending,
  uploadPending,
  onComplete,
  onUpload,
  onDownload,
}: {
  group: StaffRequestInboxGroup;
  completePending: boolean;
  uploadPending: boolean;
  onComplete: (id: string) => Promise<void>;
  onUpload: (id: string) => void;
  onDownload: (id: string) => Promise<void>;
}) {
  const pendingCount = group.requests.filter((row) => row.status === "PENDING").length;
  return (
    <li className="rounded-2xl border border-slate-200/80 p-4 dark:border-border">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
            {formatStaffCardName(group.user)}
          </p>
          <p className="mt-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            {group.user.employeeId ?? "No staff ID"} · {group.user.department?.name ?? "No department"} ·{" "}
            {group.user.designation ?? "No designation"}
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:border-border dark:bg-muted dark:text-slate-300">
          {group.requests.length} request{group.requests.length === 1 ? "" : "s"}
          {pendingCount ? ` · ${pendingCount} pending` : ""}
        </span>
      </div>
      <ul className="mt-3 space-y-3">
        {group.requests.map((row) => (
          <RequestCard
            key={row.id}
            row={row}
            completePending={completePending}
            uploadPending={uploadPending}
            onComplete={onComplete}
            onUpload={onUpload}
            onDownload={onDownload}
          />
        ))}
      </ul>
    </li>
  );
}

function RequestCard({
  row,
  completePending,
  uploadPending,
  onComplete,
  onUpload,
  onDownload,
}: {
  row: StaffRequestRecord;
  completePending: boolean;
  uploadPending: boolean;
  onComplete: (id: string) => Promise<void>;
  onUpload: (id: string) => void;
  onDownload: (id: string) => Promise<void>;
}) {
  const submitted = new Date(row.createdAt).toLocaleString("en-LK", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <li className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
            {REQUEST_TYPE_LABELS[row.type]}
          </p>
          <p className="font-sans text-xs text-slate-500">Submitted {submitted}</p>
        </div>
        <span
          className={
            row.status === "COMPLETED"
              ? "rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : row.status === "CANCELLED"
                ? "rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                : "rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          }
        >
          {row.status === "COMPLETED" ? "Completed" : row.status === "CANCELLED" ? "Cancelled" : "Pending"}
        </span>
      </div>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        <Detail label="To whom" value={row.addressedTo} />
        <Detail label="Subject" value={row.subject} />
        <Detail label="Purpose" value={row.purpose} className="sm:col-span-2" />
        <Detail
          label="Additional information"
          value={row.additionalInfo?.trim() || "None"}
          className="sm:col-span-2"
        />
      </dl>
      {(row.documents?.length ?? 0) > 0 ? (
        <ul className="mt-3 space-y-2">
          {row.documents?.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/80 px-3 py-2 dark:border-border dark:bg-card/80"
            >
              <p className="truncate font-sans text-xs font-medium text-slate-700 dark:text-slate-200">
                {file.fileName}
              </p>
              <button
                type="button"
                onClick={() => void onDownload(file.id)}
                className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
              >
                <Download className="size-3.5" />
                Download
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={uploadPending}
          className="btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
          onClick={() => onUpload(row.id)}
        >
          <Upload className="size-3.5" />
          {uploadPending ? "Uploading…" : "Upload document"}
        </button>
        {row.status === "PENDING" ? (
          <WriteButton
            pending={completePending}
            className="btn-primary h-9 rounded-lg px-3 text-xs font-medium"
            onClick={() => void onComplete(row.id)}
          >
            Mark completed
          </WriteButton>
        ) : null}
      </div>
    </li>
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
      <dd className="mt-0.5 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-200">
        {value}
      </dd>
    </div>
  );
}
