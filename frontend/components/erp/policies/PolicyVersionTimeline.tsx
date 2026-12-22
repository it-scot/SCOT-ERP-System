"use client";

import { motion } from "framer-motion";
import { BadgeCheck, Download, FileText } from "lucide-react";
import {
  downloadPolicyFile,
  formatPolicyRelativeTime,
  POLICY_STATUS_LABELS,
  policyStatusBadgeClass,
  type PolicyDocument,
} from "@/lib/policies";
import { formatStaffCardName, type Role } from "@/lib/users";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function PolicyVersionTimeline({
  versions,
  currentVersionId,
  selectedId,
  onSelect,
  actorUserId,
  actorRole,
}: {
  versions: PolicyDocument[];
  currentVersionId: string | null;
  selectedId?: string | null;
  onSelect?: (policy: PolicyDocument) => void;
  actorUserId: string;
  actorRole: Role;
}) {
  const download = (version: PolicyDocument) => {
    void downloadPolicyFile(version, { actorUserId, actorRole }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "Could not download this policy");
    });
  };
  if (versions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200/80 bg-slate-50/70 px-4 py-8 text-center dark:border-border dark:bg-muted/30">
        <p className="font-sans text-sm text-slate-500">No versions yet.</p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-0 pl-1">
      <div className="pointer-events-none absolute top-4 bottom-4 left-[1.4rem] w-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-border">
        <motion.div
          className="h-full w-full origin-top bg-gradient-to-b from-gold via-gold/70 to-transparent"
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
        />
      </div>
      {versions.map((version, index) => {
        const isCurrent = version.id === currentVersionId;
        const isSelected = version.id === selectedId;
        const isOld = !isCurrent;

        return (
          <motion.li
            key={version.id}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05, duration: 0.28 }}
            className="relative z-10 flex gap-3 pb-4 last:pb-0"
          >
            <motion.span
              initial={false}
              animate={{
                scale: isSelected || isCurrent ? 1.08 : 1,
                boxShadow: isCurrent
                  ? "0 0 0 6px rgba(244, 183, 0, 0.18)"
                  : isSelected
                    ? "0 0 0 4px rgba(244, 183, 0, 0.12)"
                    : "0 0 0 0 rgba(0,0,0,0)",
              }}
              className={cn(
                "mt-1.5 grid size-9 shrink-0 place-items-center rounded-full border text-sm",
                isCurrent
                  ? "border-gold bg-gold text-gold-foreground"
                  : isSelected
                    ? "border-gold/50 bg-gold/15 text-amber-800 dark:text-gold"
                    : "border-slate-200 bg-card text-slate-400 dark:border-border dark:bg-muted dark:text-slate-500",
              )}
              aria-hidden
            >
              {isCurrent ? (
                <BadgeCheck className="size-4" />
              ) : (
                <FileText className="size-3.5" />
              )}
            </motion.span>

            <motion.button
              type="button"
              whileHover={{ y: -1, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => onSelect?.(version)}
              className={cn(
                "min-w-0 flex-1 rounded-2xl border px-3.5 py-3 text-left transition-colors duration-300",
                isCurrent
                  ? "border-gold/70 bg-gradient-to-br from-gold/20 via-white/90 to-white/90 shadow-md dark:from-gold/20 dark:via-card dark:to-card"
                  : isSelected
                    ? "border-gold/50 bg-gold/10 shadow-sm dark:bg-gold/15"
                    : isOld
                      ? "border-slate-200/70 bg-slate-50/80 opacity-80 hover:opacity-100 hover:border-slate-300 dark:border-border dark:bg-muted/40 dark:hover:bg-muted/60"
                      : "border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "font-sans text-sm font-bold tracking-tight",
                    isCurrent || isSelected
                      ? "text-slate-900 dark:text-slate-100"
                      : "text-slate-500 dark:text-slate-400",
                  )}
                >
                  v{version.version}
                </span>
                <span className={policyStatusBadgeClass(version.status)}>
                  {POLICY_STATUS_LABELS[version.status]}
                </span>
                {isCurrent && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-gold bg-gold px-2.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wide text-gold-foreground shadow-sm">
                    <BadgeCheck className="size-3" />
                    Current approved
                  </span>
                )}
                {index === 0 && version.status === "PENDING" && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                    Latest upload
                  </span>
                )}
              </div>

              <p
                className={cn(
                  "mt-1.5 font-sans text-sm",
                  isCurrent || isSelected
                    ? "text-slate-700 dark:text-slate-200"
                    : "text-slate-500 dark:text-slate-500",
                )}
              >
                {version.title}
              </p>
              <p className="mt-1 font-sans text-xs text-slate-500">
                {formatPolicyRelativeTime(version.createdAt)} ·{" "}
                {formatStaffCardName(version.uploadedBy)}
              </p>

              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  download(version);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    download(version);
                  }
                }}
                className={cn(
                  "mt-2.5 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-sans text-[11px] font-medium transition-colors",
                  isCurrent
                    ? "border-gold/50 bg-gold/15 text-amber-900 hover:bg-gold/25 dark:text-gold"
                    : "border-slate-200/80 bg-white/80 text-steel hover:bg-muted dark:border-border dark:bg-card dark:text-primary",
                )}
              >
                <Download className="size-3" />
                Download PDF
              </span>
            </motion.button>
          </motion.li>
        );
      })}
    </ol>
  );
}
