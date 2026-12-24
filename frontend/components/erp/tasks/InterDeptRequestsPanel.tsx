"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CalendarClock,
  Inbox,
  SendHorizontal,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
  INTER_DEPT_SORT_OPTIONS,
  INTER_DEPT_STATUS_LABELS,
  INTER_DEPT_STATUSES,
  readInterDeptRequestSort,
  sortInterDeptRequests,
  writeInterDeptRequestSort,
  type InterDeptRequest,
  type InterDeptRequestSort,
  type InterDeptRequestStatus,
} from "@/lib/inter-dept-requests";
import {
  formatTaskDate,
  formatTaskDueRelative,
  TASK_PRIORITY_ACCENT,
  TASK_PRIORITY_LABELS,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const CARDS_PAGE_SIZE = 12;

const filterSelect =
  "h-9 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";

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
  const [sort, setSort] = useState<InterDeptRequestSort>("dueAsc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSort(readInterDeptRequestSort());
  }, []);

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
    let raw: InterDeptRequest[];
    if (isHod) {
      raw = (lane === "incoming" ? incoming.data : outgoing.data) ?? [];
    } else {
      const assignments = mine.data ?? [];
      raw = assignments
        .map((row) => row.request)
        .filter(
          (request, index, all) =>
            all.findIndex((item) => item.id === request.id) === index,
        )
        .filter((request) =>
          status === "ALL" ? true : request.status === status,
        );
    }
    return sortInterDeptRequests(raw, sort);
  }, [incoming.data, isHod, lane, mine.data, outgoing.data, sort, status]);

  useEffect(() => {
    setPage(1);
  }, [lane, status, sort]);

  const pageCount = Math.max(1, Math.ceil(rows.length / CARDS_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = rows.slice(
    (currentPage - 1) * CARDS_PAGE_SIZE,
    currentPage * CARDS_PAGE_SIZE,
  );

  const onSortChange = (next: InterDeptRequestSort) => {
    setSort(next);
    writeInterDeptRequestSort(next);
  };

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
    if (
      selected.fromHodId === userId ||
      (isHod && departmentId && selected.fromDepartmentId === departmentId)
    ) {
      return "requester" as const;
    }
    if (
      selected.toHodId === userId ||
      (isHod && departmentId && selected.toDepartmentId === departmentId)
    ) {
      return "receiver" as const;
    }
    return "assignee" as const;
  }, [departmentId, isHod, selected, userId]);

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
          className={filterSelect}
          aria-label="Filter by status"
        >
          <option value="ALL">All statuses</option>
          {INTER_DEPT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {INTER_DEPT_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(event) => onSortChange(event.target.value as InterDeptRequestSort)}
          className={filterSelect}
          aria-label="Sort requests"
        >
          {INTER_DEPT_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              Sort · {option.label}
            </option>
          ))}
        </select>
        <RefreshingIndicator active={fetching} />
        <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
          {rows.length} request{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      {listQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
            Could not load requests
          </p>
        </div>
      ) : rows.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70"
        >
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#071b3c]/10 to-[#224c94]/10 text-[#071b3c] dark:from-[#224c94]/30 dark:to-[#071b3c]/40 dark:text-slate-200">
            {isHod && lane === "outgoing" ? (
              <SendHorizontal className="size-7" />
            ) : (
              <Inbox className="size-7" />
            )}
          </span>
          <p className="mt-4 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            {isHod
              ? lane === "incoming"
                ? "No incoming requests"
                : "No outgoing requests"
              : "No inter-department assignments"}
          </p>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            {isHod
              ? "Requests between departments will appear here."
              : "Assignments from your HOD for other departments will appear here."}
          </p>
        </motion.div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {pageRows.map((row, index) => (
                <RequestCard
                  key={row.id}
                  request={row}
                  index={index}
                  onOpen={() => onOpenRequest(row.id)}
                />
              ))}
            </AnimatePresence>
          </div>
          {pageCount > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200/80 pt-3 font-sans text-xs text-slate-500 dark:border-border dark:text-slate-400">
              <span>
                Page {currentPage} of {pageCount}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  className="h-8 rounded-lg border bg-card px-3 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                  className="h-8 rounded-lg border bg-card px-3 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <InterDeptRequestDrawer
        request={selected}
        actorUserId={userId}
        role={selectedRole}
        departmentId={departmentId}
        onClose={onCloseRequest}
      />
    </div>
  );
}

function RequestCard({
  request,
  index,
  onOpen,
}: {
  request: InterDeptRequest;
  index: number;
  onOpen: () => void;
}) {
  const relative = formatTaskDueRelative(request.dueDate);
  const assigneeCount = request.assignments.length;

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(index * 0.035, 0.28), duration: 0.28 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onOpen}
      className={cn(
        "group border-l-[3px] rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md cursor-pointer dark:border-border dark:bg-card/90",
        TASK_PRIORITY_ACCENT[request.priority],
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-sans text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {request.title}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate font-medium text-slate-600 dark:text-slate-300">
              {request.fromDepartment.name}
            </span>
            <ArrowRight className="size-3 shrink-0 text-slate-400" />
            <span className="truncate font-medium text-slate-600 dark:text-slate-300">
              {request.toDepartment.name}
            </span>
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-sans text-xs text-slate-500 dark:text-slate-400">
            <CalendarClock className="size-3.5 shrink-0" />
            <span>{formatTaskDate(request.dueDate)}</span>
            {relative ? (
              <>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span>{relative}</span>
              </>
            ) : null}
          </p>
        </div>
        <InterDeptStatusBadge status={request.status} className="shrink-0" />
      </div>

      {assigneeCount > 0 && (
        <p className="mt-3 inline-flex items-center gap-1.5 font-sans text-xs text-slate-500 dark:text-slate-400">
          <Users className="size-3.5" />
          {assigneeCount === 1 ? "1 assignee" : `${assigneeCount} assignees`}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-border/60">
        <StatusPill status={TASK_PRIORITY_LABELS[request.priority]} />
      </div>
    </motion.button>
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
