"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileStack, Plus, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { PolicyDrawer } from "@/components/erp/policies/PolicyDrawer";
import { PolicyRejectDialog } from "@/components/erp/policies/PolicyRejectDialog";
import { PolicyUploadDialog } from "@/components/erp/policies/PolicyUploadDialog";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useApprovePolicy,
  usePendingPolicies,
  usePolicies,
  usePolicy,
  usePolicyTypes,
  useRejectPolicy,
} from "@/hooks/use-policies";
import {
  downloadPolicyFile,
  POLICY_STATUS_LABELS,
  policyHref,
  policyStatusBadgeClass,
  type PolicyDocument,
  type PolicyStatus,
} from "@/lib/policies";
import { cn } from "@/lib/utils";

export function PoliciesWorkspace() {
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("id");
  const typeFilter = searchParams.get("type") ?? "";

  const actorUserId = actor.user?.id ?? null;
  const actorRole = actor.user?.role ?? null;
  const isHr = view === "HR";
  const isCoo = view === "COO";
  const canManage = isHr || isCoo;

  const [statusFilter, setStatusFilter] = useState<PolicyStatus | "ALL">(
    isCoo ? "PENDING" : "ALL",
  );
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PolicyDocument | null>(null);

  const typesQuery = usePolicyTypes();
  const listQuery = usePolicies(actorUserId, actorRole, {
    status: statusFilter === "ALL" ? undefined : statusFilter,
    typeId: typeFilter || undefined,
  });
  const pendingQuery = usePendingPolicies(actorUserId, actorRole);
  const detailQuery = usePolicy(selectedId, actorUserId, actorRole);
  const approve = useApprovePolicy();
  const reject = useRejectPolicy();

  useEffect(() => {
    if (!ready) return;
    if (view !== "HR" && view !== "COO" && view !== "EMPLOYEE" && view !== "HOD") {
      router.replace("/");
    }
  }, [ready, router, view]);

  const rows = useMemo(() => {
    const source =
      isCoo && statusFilter === "PENDING"
        ? pendingQuery.data ?? listQuery.data ?? []
        : listQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.type.name.toLowerCase().includes(q) ||
        row.fileName.toLowerCase().includes(q),
    );
  }, [isCoo, listQuery.data, pendingQuery.data, search, statusFilter]);

  const selected =
    detailQuery.data ??
    rows.find((row) => row.id === selectedId) ??
    null;

  const openPolicy = (policy: PolicyDocument) => {
    router.push(policyHref(policy.id, policy.typeId));
  };

  const closeDrawer = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");
    const qs = params.toString();
    router.push(qs ? `/policies?${qs}` : "/policies");
  };

  if (!ready || !actorUserId || !actorRole) {
    return (
      <div className="space-y-3 p-1">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  const pendingCount = pendingQuery.data?.length ?? 0;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow={isHr ? "HR" : isCoo ? "COO" : "Campus"}
        title={isCoo ? "Policy approvals" : "Campus policies"}
      >
        {isHr && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm"
          >
            <Plus className="size-4" />
            Upload policy
          </button>
        )}
      </PageHeader>

      {isCoo && pendingCount > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          {pendingCount} polic{pendingCount === 1 ? "y" : "ies"} awaiting your approval.
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title or type…"
            className="w-full rounded-xl border border-input bg-card py-2.5 pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={typeFilter}
            onChange={(event) => {
              const params = new URLSearchParams(searchParams.toString());
              if (event.target.value) params.set("type", event.target.value);
              else params.delete("type");
              params.delete("id");
              const qs = params.toString();
              router.push(qs ? `/policies?${qs}` : "/policies");
            }}
            className="rounded-xl border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">All types</option>
            {(typesQuery.data ?? []).map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
          {canManage && (
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as PolicyStatus | "ALL")
              }
              className="rounded-xl border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="ALL">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
        {listQuery.isLoading || (isCoo && pendingQuery.isLoading) ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
              <FileStack className="size-6" />
            </span>
            <p className="mt-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
              No policies found
            </p>
            <p className="mt-1 font-sans text-xs text-slate-500">
              {isHr
                ? "Upload a PDF policy to start the COO approval flow."
                : isCoo
                  ? "Nothing is waiting for approval right now."
                  : "Approved campus policies will appear here."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="border-b bg-slate-50/80 text-xs tracking-wide text-slate-500 uppercase dark:bg-muted/40 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Version</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Updated</th>
                    <th className="px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {rows.map((row) => (
                      <motion.tr
                        key={row.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className={cn(
                          "cursor-pointer border-b last:border-0 hover:bg-muted/50",
                          selectedId === row.id && "bg-gold/10",
                        )}
                        onClick={() => openPolicy(row)}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {row.title}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {row.type.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          v{row.version}
                        </td>
                        <td className="px-4 py-3">
                          <span className={policyStatusBadgeClass(row.status)}>
                            {POLICY_STATUS_LABELS[row.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(row.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            className="text-xs font-medium text-steel hover:underline dark:text-primary"
                            onClick={(event) => {
                              event.stopPropagation();
                              downloadPolicyFile(row);
                            }}
                          >
                            Download
                          </button>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>

            <div className="grid gap-2 p-3 md:hidden">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openPolicy(row)}
                  className={cn(
                    "rounded-2xl border border-slate-200/80 bg-white/80 p-3 text-left dark:border-border dark:bg-card",
                    selectedId === row.id && "border-gold/50 bg-gold/10",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {row.title}
                      </p>
                      <p className="mt-0.5 font-sans text-xs text-slate-500">
                        {row.type.name} · v{row.version}
                      </p>
                    </div>
                    <span className={policyStatusBadgeClass(row.status)}>
                      {POLICY_STATUS_LABELS[row.status]}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <PolicyDrawer
        policy={selected}
        actorUserId={actorUserId}
        actorRole={actorRole}
        canReview={isCoo}
        approving={approve.isPending}
        rejecting={reject.isPending}
        onClose={closeDrawer}
        onApprove={() => {
          if (!selected) return;
          void approve.mutateAsync({
            id: selected.id,
            actorUserId,
            actorRole,
          });
        }}
        onReject={() => setRejectTarget(selected)}
        onSelectVersion={openPolicy}
      />

      <PolicyRejectDialog
        policy={rejectTarget}
        pending={reject.isPending}
        onClose={() => setRejectTarget(null)}
        onConfirm={(reason) => {
          if (!rejectTarget) return;
          void reject
            .mutateAsync({
              id: rejectTarget.id,
              actorUserId,
              actorRole,
              reason,
            })
            .then(() => setRejectTarget(null));
        }}
      />

      {isHr && (
        <PolicyUploadDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          actorUserId={actorUserId}
          actorRole={actorRole}
        />
      )}
    </div>
  );
}
