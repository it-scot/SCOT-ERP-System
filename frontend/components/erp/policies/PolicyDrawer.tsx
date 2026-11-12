"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, X } from "lucide-react";
import {
  downloadPolicyFile,
  POLICY_STATUS_LABELS,
  policyStatusBadgeClass,
  type PolicyDocument,
} from "@/lib/policies";
import { usePolicyVersions } from "@/hooks/use-policies";
import type { Role } from "@/lib/users";
import { PolicyVersionTimeline } from "@/components/erp/policies/PolicyVersionTimeline";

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
  onApprove?: () => void;
  onReject?: () => void;
  onSelectVersion?: (policy: PolicyDocument) => void;
}) {
  const versionsQuery = usePolicyVersions(
    policy?.typeId,
    actorUserId,
    actorRole,
  );

  return (
    <AnimatePresence>
      {policy && (
        <>
          <motion.button
            type="button"
            aria-label="Close drawer"
            className="fixed inset-0 z-[70] bg-navy/30 backdrop-blur-[2px] dark:bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-labelledby="policy-drawer-title"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="fixed inset-y-0 right-0 z-[75] flex w-full max-w-lg flex-col border-l border-slate-200/80 bg-card shadow-2xl dark:border-border"
          >
            <div className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="font-sans text-[10px] font-semibold tracking-widest text-amber-700 uppercase dark:text-amber-400">
                  {policy.type.name} · v{policy.version}
                </p>
                <h2
                  id="policy-drawer-title"
                  className="mt-1 font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {policy.title}
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className={policyStatusBadgeClass(policy.status)}>
                    {POLICY_STATUS_LABELS[policy.status]}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-9 place-items-center rounded-lg hover:bg-muted"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
              {policy.description && (
                <section>
                  <h3 className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Description
                  </h3>
                  <p className="mt-1 font-sans text-sm text-slate-700 dark:text-slate-300">
                    {policy.description}
                  </p>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-border dark:bg-muted/30">
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Uploaded by</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">
                      {policy.uploadedBy.fullName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Uploaded on</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">
                      {new Date(policy.createdAt).toLocaleString()}
                    </dd>
                  </div>
                  {policy.reviewedBy && (
                    <div>
                      <dt className="text-xs text-slate-500">Reviewed by</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200">
                        {policy.reviewedBy.fullName}
                      </dd>
                    </div>
                  )}
                  {policy.rejectionReason && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500">Rejection reason</dt>
                      <dd className="font-medium text-rose-700 dark:text-rose-300">
                        {policy.rejectionReason}
                      </dd>
                    </div>
                  )}
                </dl>
                <button
                  type="button"
                  onClick={() => downloadPolicyFile(policy)}
                  className="btn-outline mt-3 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm"
                >
                  <Download className="size-4" />
                  Download this version
                </button>
              </section>

              <section>
                <h3 className="mb-3 font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Version history
                </h3>
                {versionsQuery.isLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
                    ))}
                  </div>
                ) : (
                  <PolicyVersionTimeline
                    versions={versionsQuery.data?.versions ?? []}
                    currentVersionId={versionsQuery.data?.currentVersionId ?? null}
                    selectedId={policy.id}
                    onSelect={onSelectVersion}
                  />
                )}
              </section>
            </div>

            {canReview && policy.status === "PENDING" && (
              <div className="flex gap-2 border-t px-4 py-3 sm:px-5">
                <button
                  type="button"
                  disabled={rejecting || approving}
                  onClick={onReject}
                  className="btn-outline flex-1 rounded-xl px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={approving || rejecting}
                  onClick={onApprove}
                  className="btn-primary flex-1 rounded-xl px-3 py-2.5 text-sm"
                >
                  {approving ? "Approving…" : "Approve"}
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
