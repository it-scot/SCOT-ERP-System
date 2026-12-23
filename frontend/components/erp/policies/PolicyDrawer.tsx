"use client";

import { motion } from "framer-motion";
import { useRef } from "react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { WriteButton } from "@/components/erp/WriteButton";
import {
  BadgeCheck,
  CalendarDays,
  Download,
  FileStack,
  FileText,
  History,
  ShieldAlert,
  UserCheck,
  UserRound,
  X,
} from "lucide-react";
import {
  downloadPolicyFile,
  formatPolicyRelativeTime,
  POLICY_STATUS_LABELS,
  policyStatusBadgeClass,
  type PolicyDocument,
} from "@/lib/policies";
import { formatStaffCardName } from "@/lib/users";
import { toast } from "sonner";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { usePolicyVersions } from "@/hooks/use-policies";
import type { Role } from "@/lib/users";
import { PolicyVersionTimeline } from "@/components/erp/policies/PolicyVersionTimeline";
import { cn } from "@/lib/utils";

function MetaRow({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2.5 dark:border-border dark:bg-card/70">
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          tone ?? "bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold",
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0">
        <p className="font-sans text-[11px] font-medium tracking-wide text-slate-500 uppercase">
          {label}
        </p>
        <p className="mt-0.5 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
          {value}
        </p>
      </div>
    </div>
  );
}

export function PolicyDrawer({
  policy,
  actorUserId,
  actorRole,
  canReview,
  approving,
  rejecting,
  onClose,
  onApprove,
  onReject,
  onSelectVersion,
}: {
  policy: PolicyDocument | null;
  actorUserId: string;
  actorRole: Role;
  canReview?: boolean;
  approving?: boolean;
  rejecting?: boolean;
  onClose: () => void;
  onApprove?: () => void | Promise<unknown>;
  onReject?: () => void;
  onSelectVersion?: (policy: PolicyDocument) => void;
}) {
  const cached = useRef<PolicyDocument | null>(policy);
  if (policy) cached.current = policy;
  const display = policy ?? cached.current;
  const open = Boolean(policy);
  useAutoReadNotifications(
    actorUserId,
    open && display ? { policyDocumentId: display.id } : null,
  );
  const versionsQuery = usePolicyVersions(
    display?.typeId,
    actorUserId,
    actorRole,
  );
  const isCurrentApproved =
    Boolean(display) && versionsQuery.data?.currentVersionId === display?.id;
  const currentVersion = versionsQuery.data?.versions.find(
    (row) => row.id === versionsQuery.data?.currentVersionId,
  );
  const reviewedAt = display?.approvedAt || display?.rejectedAt || null;

  if (!display) return null;

  const doc = display;

  return (
    <ViewDrawerChrome
      open={open}
      onClose={onClose}
      labelledBy="policy-drawer-title"
      panelClassName="max-w-lg"
    >
            <div className="relative overflow-hidden border-b border-slate-200/80 dark:border-border">
              <div className="absolute inset-0 bg-gradient-to-br from-navy/90 via-[#12407a] to-steel dark:from-navy dark:via-[#0b274f] dark:to-[#163a6e]" />
              <div className="absolute -top-10 -right-8 size-36 rounded-full bg-gold/20 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3 px-4 py-5 sm:px-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15 text-gold ring-1 ring-white/25 backdrop-blur-sm">
                      <FileStack className="size-5" />
                    </span>
                    <p className="min-w-0 font-sans text-lg font-bold tracking-tight text-white sm:text-xl">
                      <span className="text-gold">{doc.type.name}</span>
                      <span className="mx-1.5 text-white/50">·</span>
                      <span className="text-white">v{doc.version}</span>
                    </p>
                  </div>
                  <h2
                    id="policy-drawer-title"
                    className="mt-2.5 font-sans text-base font-semibold tracking-tight text-white/85 sm:text-lg"
                  >
                    {doc.title}
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className={policyStatusBadgeClass(doc.status)}>
                      {POLICY_STATUS_LABELS[doc.status]}
                    </span>
                    {isCurrentApproved && (
                      <motion.span
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-gold px-3 py-1 text-xs font-semibold text-gold-foreground shadow-[0_0_0_4px_rgba(244,183,0,0.18)]"
                      >
                        <BadgeCheck className="size-3.5" />
                        Current approved
                      </motion.span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid size-9 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
              {!isCurrentApproved && currentVersion && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-gold/40 bg-gold/10 px-3.5 py-3 text-sm text-amber-950 dark:border-gold/50 dark:bg-gold/10 dark:text-amber-50"
                >
                  <div className="flex items-start gap-2.5">
                    <BadgeCheck className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-gold" />
                    <p>
                      You are viewing a non-current version. Jump to{" "}
                      <button
                        type="button"
                        className="font-semibold text-amber-900 underline underline-offset-2 dark:text-gold"
                        onClick={() => onSelectVersion?.(currentVersion)}
                      >
                        v{currentVersion.version} (current approved)
                      </button>
                      .
                    </p>
                  </div>
                </motion.div>
              )}

              {doc.description && (
                <motion.section
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 }}
                  className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <FileText className="size-3.5 text-steel dark:text-gold" />
                    <h3 className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Description
                    </h3>
                  </div>
                  <p className="font-sans text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {doc.description}
                  </p>
                </motion.section>
              )}

              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 }}
                className="space-y-2.5"
              >
                <h3 className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Details
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <MetaRow
                    icon={UserRound}
                    label="Uploaded by"
                    value={formatStaffCardName(doc.uploadedBy)}
                  />
                  <MetaRow
                    icon={CalendarDays}
                    label="Uploaded"
                    value={`${new Date(doc.createdAt).toLocaleDateString()} · ${formatPolicyRelativeTime(doc.createdAt)}`}
                  />
                  {doc.reviewedBy && (
                    <MetaRow
                      icon={UserCheck}
                      label="Reviewed by"
                      value={formatStaffCardName(doc.reviewedBy)}
                      tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    />
                  )}
                  {reviewedAt && (
                    <MetaRow
                      icon={CalendarDays}
                      label={doc.status === "REJECTED" ? "Rejected" : "Approved"}
                      value={`${new Date(reviewedAt).toLocaleDateString()} · ${formatPolicyRelativeTime(reviewedAt)}`}
                      tone={
                        doc.status === "REJECTED"
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                          : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      }
                    />
                  )}
                </div>

                {doc.rejectionReason && (
                  <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-3.5 py-3 dark:border-rose-800 dark:bg-rose-950/30">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
                      <ShieldAlert className="size-3.5" />
                    </span>
                    <div>
                      <p className="font-sans text-[11px] font-medium tracking-wide text-rose-700 uppercase dark:text-rose-300">
                        Rejection reason
                      </p>
                      <p className="mt-0.5 font-sans text-sm text-rose-800 dark:text-rose-200">
                        {doc.rejectionReason}
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void downloadPolicyFile(doc, { actorUserId, actorRole }).catch(
                      (error: unknown) => {
                        toast.error(
                          error instanceof Error
                            ? error.message
                            : "Could not download this policy",
                        );
                      },
                    );
                  }}
                  className="btn-primary mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm sm:w-auto"
                >
                  <Download className="size-4" />
                  Download this version
                </button>
              </motion.section>

              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="size-3.5 text-steel dark:text-gold" />
                    <h3 className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Version history
                    </h3>
                  </div>
                  {versionsQuery.data?.versions.length ? (
                    <span className="font-sans text-[11px] text-slate-500">
                      {versionsQuery.data.versions.length} version
                      {versionsQuery.data.versions.length === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </div>
                {versionsQuery.isLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
                    ))}
                  </div>
                ) : (
                  <PolicyVersionTimeline
                    versions={versionsQuery.data?.versions ?? []}
                    currentVersionId={versionsQuery.data?.currentVersionId ?? null}
                    selectedId={doc.id}
                    onSelect={onSelectVersion}
                    actorUserId={actorUserId}
                    actorRole={actorRole}
                  />
                )}
              </motion.section>
            </div>

            {canReview && doc.status === "PENDING" && (
              <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 bg-card/95 px-4 py-3 backdrop-blur dark:border-border sm:px-5">
                <button
                  type="button"
                  disabled={rejecting || approving}
                  onClick={onReject}
                  className="btn-outline w-full rounded-xl px-3 py-2.5 text-sm text-rose-700 hover:scale-[1.01] active:scale-[0.99] dark:text-rose-300"
                >
                  Reject
                </button>
                <WriteButton
                  type="button"
                  pending={approving}
                  disabled={rejecting}
                  onClick={() => onApprove?.()}
                  className="btn-primary w-full rounded-xl px-3 py-2.5 text-sm hover:scale-[1.01] active:scale-[0.99]"
                >
                  {approving ? "Approving…" : "Approve"}
                </WriteButton>
              </div>
            )}
    </ViewDrawerChrome>
  );
}
