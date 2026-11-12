"use client";

import { motion } from "framer-motion";
import { Download, FileText } from "lucide-react";
import {
  downloadPolicyFile,
  POLICY_STATUS_LABELS,
  policyStatusBadgeClass,
  type PolicyDocument,
} from "@/lib/policies";
import { cn } from "@/lib/utils";

export function PolicyVersionTimeline({
  versions,
  currentVersionId,
  selectedId,
  onSelect,
}: {
  versions: PolicyDocument[];
  currentVersionId: string | null;
  selectedId?: string | null;
  onSelect?: (policy: PolicyDocument) => void;
}) {
  if (versions.length === 0) {
    return (
      <p className="font-sans text-sm text-slate-500">No versions yet.</p>
    );
  }

  return (
    <ol className="relative space-y-0 pl-2">
      <div className="pointer-events-none absolute top-3 bottom-3 left-[1.35rem] w-1 rounded-full bg-slate-200/80 dark:bg-border" />
      {versions.map((version, index) => {
        const isCurrent = version.id === currentVersionId;
        const isSelected = version.id === selectedId;
        const isOld = !isCurrent && version.status === "APPROVED";
        return (
          <li key={version.id} className="relative z-10 flex gap-3 pb-5 last:pb-0">
            <motion.span
              initial={false}
              animate={{ scale: isSelected || isCurrent ? 1.05 : 1 }}
              className={cn(
                "mt-1 grid size-9 shrink-0 place-items-center rounded-full border text-sm",
                isCurrent
                  ? "border-gold bg-gold text-gold-foreground shadow-md"
                  : isOld || version.status !== "APPROVED"
                    ? "border-slate-200 bg-slate-100 text-slate-400 dark:border-border dark:bg-muted dark:text-slate-500"
                    : "border-slate-200 bg-card text-slate-500 dark:border-border",
              )}
              aria-hidden
            >
              {isCurrent ? "📄" : <FileText className="size-3.5" />}
            </motion.span>
            <button
              type="button"
              onClick={() => onSelect?.(version)}
              className={cn(
                "min-w-0 flex-1 rounded-2xl border px-3 py-2.5 text-left transition-all duration-300 hover:scale-[1.01] active:scale-[0.99]",
                isSelected
                  ? "border-gold/60 bg-gold/10 shadow-sm dark:bg-gold/15"
                  : isCurrent
                    ? "border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90"
                    : "border-slate-200/60 bg-slate-50/70 opacity-75 dark:border-border dark:bg-muted/40",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "font-sans text-sm font-semibold tracking-tight",
                    isCurrent
                      ? "text-slate-900 dark:text-slate-100"
                      : "text-slate-500 dark:text-slate-400",
                  )}
                >
                  v{version.version}
                  {isCurrent ? " · Current" : ""}
                </span>
                <span className={policyStatusBadgeClass(version.status)}>
                  {POLICY_STATUS_LABELS[version.status]}
                </span>
                {index === 0 && version.status === "PENDING" && (
                  <span className="font-sans text-[10px] uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    Latest upload
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "mt-1 font-sans text-sm",
                  isCurrent
                    ? "text-slate-700 dark:text-slate-300"
                    : "text-slate-500 dark:text-slate-500",
                )}
              >
                {version.title}
              </p>
              <p className="mt-0.5 font-sans text-xs text-slate-500">
                {new Date(version.createdAt).toLocaleDateString()} ·{" "}
                {version.uploadedBy.fullName}
              </p>
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  downloadPolicyFile(version);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    downloadPolicyFile(version);
                  }
                }}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 font-sans text-[11px] font-medium text-steel hover:bg-muted dark:border-border dark:bg-card dark:text-primary"
              >
                <Download className="size-3" />
                Download PDF
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
