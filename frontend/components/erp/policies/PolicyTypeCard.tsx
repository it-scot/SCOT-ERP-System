"use client";

import { motion } from "framer-motion";
import { Download, FileStack } from "lucide-react";
import {
  downloadPolicyFile,
  formatPolicyRelativeTime,
  POLICY_STATUS_LABELS,
  policyStatusBadgeClass,
  type PolicyTypeCardModel,
} from "@/lib/policies";
import type { Role } from "@/lib/users";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function PolicyTypeCard({
  card,
  selected,
  onOpen,
  actorUserId,
  actorRole,
}: {
  card: PolicyTypeCardModel;
  selected?: boolean;
  onOpen: () => void;
  actorUserId: string;
  actorRole: Role | null;
}) {
  const empty = card.versionCount === 0;
  const approvedLabel = card.latestApproved
    ? `v${card.latestApproved.version} · Approved`
    : "No approved version";

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={empty ? undefined : { y: -2 }}
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-300 dark:border-border dark:bg-card/90 sm:p-5",
        empty
          ? "opacity-90"
          : "cursor-pointer hover:shadow-md hover:scale-[1.01] active:scale-[0.99]",
        selected && "border-gold/60 bg-gold/10 shadow-md dark:bg-gold/10",
      )}
      onClick={() => {
        if (!empty) onOpen();
      }}
      role={empty ? undefined : "button"}
      tabIndex={empty ? undefined : 0}
      onKeyDown={(event) => {
        if (empty) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
            <FileStack className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {card.typeName}
            </h3>
            <p className="mt-1 font-sans text-sm text-slate-600 dark:text-slate-300">
              {empty ? "No policies yet" : approvedLabel}
            </p>
          </div>
        </div>
        {card.status && (
          <span className={policyStatusBadgeClass(card.status)}>
            {POLICY_STATUS_LABELS[card.status]}
          </span>
        )}
      </div>

      {empty ? (
        <p className="mt-4 font-sans text-xs text-slate-500">
          No versions available for this type yet.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-slate-500">
            <span>
              {card.versionCount} version{card.versionCount === 1 ? "" : "s"}
            </span>
            <span aria-hidden>·</span>
            <span>Updated {formatPolicyRelativeTime(card.lastUpdatedAt)}</span>
          </div>
          <button
            type="button"
            disabled={!card.latestApproved}
            onClick={(event) => {
              event.stopPropagation();
              if (!card.latestApproved) return;
              void downloadPolicyFile(
                card.latestApproved,
                actorRole ? { actorUserId, actorRole } : undefined,
              ).catch(
                (error: unknown) => {
                  toast.error(
                    error instanceof Error ? error.message : "Could not download this policy",
                  );
                },
              );
            }}
            className="btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-3.5" />
            Download
          </button>
        </div>
      )}
    </motion.article>
  );
}
