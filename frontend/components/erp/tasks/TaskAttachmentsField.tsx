"use client";

import { Paperclip, X } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { assertTicketAttachmentFile, TICKET_ATTACHMENT_ACCEPT } from "@/lib/files";

const DEFAULT_MAX_FILES = 5;

export function TaskAttachmentsField({
  files,
  onChange,
  maxMb,
  maxFiles = DEFAULT_MAX_FILES,
  accept = TICKET_ATTACHMENT_ACCEPT,
  hint,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  maxMb: number;
  maxFiles?: number;
  accept?: string;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;

    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= maxFiles) {
        toast.error(`You can attach up to ${maxFiles} files`);
        break;
      }
      try {
        assertTicketAttachmentFile(file, maxMb);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Invalid attachment");
        continue;
      }
      const duplicate = next.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified,
      );
      if (duplicate) continue;
      next.push(file);
    }
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
        Attachments
      </span>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          addFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-transparent px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/40 dark:border-border dark:hover:bg-muted/30"
      >
        <Paperclip className="size-4 shrink-0" />
        <span>
          {hint ?? `JPG, PNG, WEBP, or PDF (max ${maxMb} MB each · up to ${maxFiles})`}
        </span>
      </button>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-muted/50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-border dark:bg-muted/30 dark:text-slate-200"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Paperclip className="size-3 shrink-0 text-slate-500 dark:text-slate-400" />
                <span className="truncate">{file.name}</span>
              </span>
              <button
                type="button"
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                className="shrink-0 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                aria-label={`Remove ${file.name}`}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
