"use client";

import { motion } from "framer-motion";
import { FileStack, Plus, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { PolicyDrawer } from "@/components/erp/policies/PolicyDrawer";
import { PolicyRejectDialog } from "@/components/erp/policies/PolicyRejectDialog";
import { PolicyTypeCard } from "@/components/erp/policies/PolicyTypeCard";
import { PolicyUploadDialog } from "@/components/erp/policies/PolicyUploadDialog";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useApprovePolicy,
  usePendingPolicies,
  usePoliciesPage,
  usePolicy,
  usePolicyTypes,
  useRejectPolicy,
} from "@/hooks/use-policies";
import {
  buildPolicyTypeCards,
  policyHref,
  type PolicyDocument,
  type PolicyStatus,
} from "@/lib/policies";

export function PoliciesWorkspace({
  embedded = false,
  basePath = "/policies",
}: {
  embedded?: boolean;
  /** List/detail URL base — `/policies` or `/approvals` (with tab=policy). */
  basePath?: string;
} = {}) {
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("id");

  const actorUserId = actor.user?.id ?? null;
  const actorRole =
    actor.user?.role ??
    (view === "HR" ||
    view === "COO" ||
    view === "DI" ||
    view === "ADMIN_LOGISTICS"
      ? view
      : null);
  const isHr = view === "HR";
  const isCoo = view === "COO";
  // Same list/filter UX as HR: see pending + approved + rejected (upload stays HR-only).
  const canSeeAllStatuses =
    isHr || isCoo || view === "DI" || view === "ADMIN_LOGISTICS";
  const onApprovals = basePath === "/approvals" || embedded;
  // Approvals tab focuses the pending queue; the Policy page defaults to all statuses.
  const defaultStatusFilter: PolicyStatus | "ALL" =
    onApprovals && isCoo ? "PENDING" : "ALL";

  const buildHref = (policyId?: string | null) => {
    const params = new URLSearchParams();
    if (onApprovals) params.set("tab", "policy");
    if (policyId) params.set("id", policyId);
    const qs = params.toString();
    return qs
      ? `${onApprovals ? "/approvals" : "/policies"}?${qs}`
      : onApprovals
        ? "/approvals?tab=policy"
        : "/policies";
  };

  const [statusFilter, setStatusFilter] = useState<PolicyStatus | "ALL">(
    defaultStatusFilter,
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 24;
  const [uploadOpen, setUploadOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PolicyDocument | null>(null);

  const typesQuery = usePolicyTypes();
  const listQuery = usePoliciesPage(actorUserId, actorRole, {
    page,
    limit: PAGE_SIZE,
    status: statusFilter === "ALL" ? undefined : statusFilter,
  });
  const pendingQuery = usePendingPolicies(actorUserId, actorRole);
  const detailQuery = usePolicy(selectedId, actorUserId, actorRole);
  const approve = useApprovePolicy();
  const reject = useRejectPolicy();

  useEffect(() => {
    if (!ready || embedded) return;
    if (
      view !== "HR" &&
      view !== "COO" &&
      view !== "EMPLOYEE" &&
      view !== "HOD" &&
      view !== "ADMIN_LOGISTICS" &&
      view !== "DI"
    ) {
      router.replace("/");
    }
  }, [embedded, ready, router, view]);

  // Drop legacy ?type= from the URL so old links do not keep filtering the grid.
  useEffect(() => {
    if (embedded || !searchParams.has("type")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("type");
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath);
  }, [basePath, embedded, router, searchParams]);

  const documents = useMemo(() => {
    if (isCoo && statusFilter === "PENDING") {
      return listQuery.data?.items ?? pendingQuery.data ?? [];
    }
    return listQuery.data?.items ?? [];
  }, [isCoo, listQuery.data, pendingQuery.data, statusFilter]);

  const totalPolicies = listQuery.data?.total ?? documents.length;
  const pageCount = Math.max(1, listQuery.data?.pageCount ?? 1);
  const currentPage = Math.min(page, pageCount);

  const cards = useMemo(() => {
    const built = buildPolicyTypeCards(typesQuery.data ?? [], documents);
    const q = search.trim().toLowerCase();

    return built.filter((card) => {
      if (statusFilter !== "ALL") {
        const matchesStatus =
          statusFilter === "PENDING"
            ? card.versions.some((doc) => doc.status === "PENDING")
            : statusFilter === "APPROVED"
              ? Boolean(card.latestApproved)
              : card.versions.some((doc) => doc.status === "REJECTED");
        if (!matchesStatus) return false;
      }

      if (!q) return true;
      return (
        card.typeName.toLowerCase().includes(q) ||
        card.versions.some(
          (doc) =>
            doc.title.toLowerCase().includes(q) ||
            doc.fileName.toLowerCase().includes(q),
        )
      );
    });
  }, [documents, search, statusFilter, typesQuery.data]);

  const selected =
    detailQuery.data ??
    documents.find((row) => row.id === selectedId) ??
    null;

  const openPolicy = (policy: PolicyDocument) => {
    router.push(onApprovals ? buildHref(policy.id) : policyHref(policy.id));
  };

  const openCard = (document: PolicyDocument | null) => {
    if (!document) return;
    router.push(onApprovals ? buildHref(document.id) : policyHref(document.id));
  };

  const closeDrawer = () => {
    router.push(buildHref(null));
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
  const loading =
    listQuery.isLoading ||
    typesQuery.isLoading ||
    (isCoo && pendingQuery.isLoading);

  return (
    <div className={embedded ? "space-y-5" : "mx-auto max-w-7xl space-y-5"}>
      {!embedded && (
        <PageHeader
          eyebrow={
            isHr
              ? "HR"
              : isCoo
                ? "COO"
                : view === "DI"
                  ? "DI"
                  : view === "ADMIN_LOGISTICS"
                    ? "Admin"
                    : "Campus"
          }
          title="Campus policies"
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
      )}

      {onApprovals && isCoo && pendingCount > 0 && (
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
            placeholder="Search type or title…"
            className="w-full rounded-xl border border-input bg-card py-2.5 pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {canSeeAllStatuses && (
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as PolicyStatus | "ALL");
                setPage(1);
              }}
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

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="flex flex-col items-center rounded-2xl border border-rose-200/80 bg-rose-50/70 px-6 py-14 text-center shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30">
          <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-200">
            Could not load campus policies
          </p>
          <p className="mt-1 font-sans text-xs text-rose-700/80 dark:text-rose-300/80">
            {listQuery.error instanceof Error ? listQuery.error.message : "Please try again."}
          </p>
          <button
            type="button"
            onClick={() => void listQuery.refetch()}
            className="btn-outline mt-4 h-8 rounded-lg px-3 text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : cards.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white/90 px-6 py-14 text-center shadow-sm dark:border-border dark:bg-card/90">
          <span className="grid size-12 place-items-center rounded-2xl bg-navy/5 text-steel dark:bg-gold/10 dark:text-gold">
            <FileStack className="size-6" />
          </span>
          <p className="mt-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
            No policy types found
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500">
            {isHr
              ? "Upload a PDF policy to start the COO approval flow."
              : canSeeAllStatuses
                ? "Nothing matches this filter right now."
                : "Approved campus policies will appear here."}
          </p>
        </div>
      ) : (
        <motion.div
          layout
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          {cards.map((card) => (
            <PolicyTypeCard
              key={card.typeId}
              card={card}
              selected={
                Boolean(selected) &&
                (selected?.typeId === card.typeId ||
                  selectedId === card.openDocument?.id ||
                  selectedId === card.latestApproved?.id)
              }
              onOpen={() => openCard(card.openDocument)}
              actorUserId={actorUserId ?? ""}
              actorRole={actorRole}
            />
          ))}
        </motion.div>
      )}

      {pageCount > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 text-xs text-slate-600 dark:border-border dark:bg-card/90 dark:text-slate-300">
          <span>
            Page {currentPage} of {pageCount} ({totalPolicies} policies)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-outline h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              className="btn-outline h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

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
          return approve.mutateAsync({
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
