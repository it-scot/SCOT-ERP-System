"use client";

import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { downloadFromUrl } from "@/lib/profile";

export function LeavePolicyDownloadButton({
  pdfUrl,
  fileName,
  loading,
  variant = "button",
}: {
  pdfUrl?: string | null;
  fileName?: string | null;
  loading?: boolean;
  variant?: "button" | "muted";
}) {
  if (loading) {
    return (
      <div className="h-9 w-44 animate-pulse rounded-lg bg-slate-100 dark:bg-muted" />
    );
  }

  if (!pdfUrl) {
    if (variant === "muted") {
      return (
        <p className="inline-flex items-center gap-1.5 font-sans text-xs text-slate-500 dark:text-slate-400">
          <FileText className="size-3.5" />
          Policy not available
        </p>
      );
    }
    return null;
  }

  const download = () => {
    try {
      downloadFromUrl(pdfUrl, fileName?.trim() || "SCOT-Leave-Policy.pdf");
      toast.success("Leave policy downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download leave policy");
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      className="btn-outline inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
    >
      <Download className="size-3.5" />
      Download Leave Policy
    </button>
  );
}
