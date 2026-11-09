"use client";

import { AnimatePresence } from "framer-motion";
import { Inbox, SendHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { InterDeptRequestDrawer } from "@/components/erp/tasks/InterDeptRequestDrawer";
import { InterDeptStatusBadge } from "@/components/erp/tasks/InterDeptStatusBadge";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
import { StatusPill } from "@/components/erp/StatusPill";
import {
  useIncomingInterDeptRequests,
  useInterDeptRequest,
  useMyInterDeptAssignments,
  useOutgoingInterDeptRequests,
} from "@/hooks/use-inter-dept-requests";
import {
  INTER_DEPT_STATUS_LABELS,
  INTER_DEPT_STATUSES,
  type InterDeptRequest,
  type InterDeptRequestStatus,
} from "@/lib/inter-dept-requests";
import { formatTaskDate, TASK_PRIORITY_LABELS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

export function InterDeptRequestsPanel({
  userId,
  isHod,
  departmentId,
  selectedRequestId,
  onOpenRequest,
  onCloseRequest,
}: {
  userId: string;
  isHod: boolean;
  departmentId: string | null;
  selectedRequestId: string | null;
  onOpenRequest: (id: string) => void;
  onCloseRequest: () => void;
}) {
  const [lane, setLane] = useState<"incoming" | "outgoing">(isHod ? "incoming" : "outgoing");
  const [status, setStatus] = useState<InterDeptRequestStatus | "ALL">("ALL");

  const outgoing = useOutgoingInterDeptRequests(
    isHod && lane === "outgoing" ? userId : null,
    status === "ALL" ? undefined : status,
  );
  const incoming = useIncomingInterDeptRequests(
    isHod && lane === "incoming" ? userId : null,
    status === "ALL" ? undefined : status,
  );
  const mine = useMyInterDeptAssignments(isHod ? null : userId);

  const listQuery = isHod ? (lane === "incoming" ? incoming : outgoing) : mine;
  const rows: InterDeptRequest[] = useMemo(() => {
    if (isHod) return listQuery.data ?? [];
    const assignments = mine.data ?? [];
    return assignments
      .map((row) => row.request)
      .filter((request, index, all) => all.findIndex((item) => item.id === request.id) === index)
      .filter((request) => (status === "ALL" ? true : request.status === status));
  }, [isHod, listQuery.data, mine.data, status]);

  const selectedFromList = useMemo(() => {
    if (!selectedRequestId) return null;
    return rows.find((row) => row.id === selectedRequestId) ?? null;
  }, [rows, selectedRequestId]);
  const detailFallback = useInterDeptRequest(
    selectedRequestId && !selectedFromList ? selectedRequestId : null,
    userId,
  );
  const selected = selectedFromList ?? detailFallback.data ?? null;

  const selectedRole = useMemo(() => {
    if (!selected) return "assignee" as const;
    if (selected.fromHodId === userId) return "requester" as const;
    if (selected.toHodId === userId) return "receiver" as const;
    return "assignee" as const;
  }, [selected, userId]);

  const fetching = Boolean(listQuery.isFetching && !listQuery.isLoading);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {isHod && (
          <div className="inline-flex rounded-xl border bg-card p-1">
            <LaneButton
              active={lane === "incoming"}
              onClick={() => setLane("incoming")}
              icon={<Inbox className="size-3.5" />}
              label="Incoming"
            />
            <LaneButton
              active={lane === "outgoing"}
              onClick={() => setLane("outgoing")}
              icon={<SendHorizontal className="size-3.5" />}
              label="Outgoing"
            />
          </div>
        )}
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as InterDeptRequestStatus | "ALL")}
          className="h-9 rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="ALL">All statuses</option>
          {INTER_DEPT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {INTER_DEPT_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        <RefreshingIndicator active={fetching} />
        <p className="font-sans text-xs text-slate-500">
          {rows.length} request{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      {listQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          Could not load requests
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-14 text-center dark:border-border dark:bg-card/70">
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            {isHod
              ? lane === "incoming"
                ? "No incoming requests"
                : "No outgoing requests"
              : "No inter-department assignments"}
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500">
            {isHod
              ? "Requests between departments will appear here."
              : "Assignments from your HOD for other departments will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => onOpenRequest(row.id)}
              className="w-full rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-all hover:shadow-md dark:border-border dark:bg-card/90"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {row.title}
                  </p>
                  <p className="mt-1 font-sans text-xs text-slate-500">
                    {row.fromDepartment.name} → {row.toDepartment.name} · Due{" "}
                    {formatTaskDate(row.dueDate)}
                    {row.assignments.length > 0
                      ? ` · ${row.assignments.length} assignee${row.assignments.length === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={TASK_PRIORITY_LABELS[row.priority]} />
                  <InterDeptStatusBadge status={row.status} />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>
        {selected && (
          <InterDeptRequestDrawer
            request={selected}
            actorUserId={userId}
            role={selectedRole}
            departmentId={departmentId}
            onClose={onCloseRequest}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function LaneButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors",
        active
          ? "bg-navy text-white dark:bg-gold dark:text-navy"
          : "text-slate-600 hover:bg-muted dark:text-slate-300",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
