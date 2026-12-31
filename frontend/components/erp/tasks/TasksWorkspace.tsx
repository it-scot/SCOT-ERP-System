"use client";

import { FileDown, LayoutGrid, Plus, SendHorizontal, Table2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { AssignTaskDialog } from "@/components/erp/tasks/AssignTaskDialog";
import { InterDeptRequestsPanel } from "@/components/erp/tasks/InterDeptRequestsPanel";
import { MyTasksCards } from "@/components/erp/tasks/MyTasksCards";
import { RefreshingIndicator } from "@/components/erp/tasks/RefreshingIndicator";
import { SendInterDeptRequestDialog } from "@/components/erp/tasks/SendInterDeptRequestDialog";
import { TaskDrawer } from "@/components/erp/tasks/TaskDrawer";
import { TaskSummaryCards } from "@/components/erp/tasks/TaskSummaryCards";
import { TaskTable } from "@/components/erp/tasks/TaskTable";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import { useMyTasks, useTask, useTaskSummary, useTeamTasks } from "@/hooks/use-tasks";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";
import { formatStaffCardName, isInactiveStaff } from "@/lib/users";
import { downloadTaskSummaryPdf } from "@/lib/task-report-pdf";
import {
  groupTeamTasks,
  monthLabel,
  MY_TASKS_SORT_OPTIONS,
  TEAM_TASKS_SORT_OPTIONS,
  readMyTasksLayout,
  readMyTasksSort,
  readTeamTasksSort,
  sortMyTasks,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  writeMyTasksLayout,
  writeMyTasksSort,
  writeTeamTasksSort,
  type MyTasksLayout,
  type MyTasksSort,
  type TaskGroup,
  type TaskStatus,
  type TeamTask,
  type TeamTasksSort,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const filterSelect =
  "h-9 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";

const now = new Date();
const DEFAULT_YEAR = now.getFullYear();
const DEFAULT_MONTH = now.getMonth() + 1;

type WorkspaceTab = "tasks" | "requests";

export function TasksWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const settingsQuery = useSettings();
  const userId = actor.user?.id ?? null;
  const isHod = view === "HOD" && actor.user?.role === "HOD";
  const subTabCounts = useSubTabNotificationCounts(userId, view);
  const selectedId = searchParams.get("id");
  const selectedRequestId = searchParams.get("request");
  const assignFromUrl = searchParams.get("assign") === "1";
  const tabParam = searchParams.get("tab");
  const activeTab: WorkspaceTab =
    tabParam === "requests" || selectedRequestId ? "requests" : "tasks";

  const [assignOpen, setAssignOpen] = useState(false);
  const [sendRequestOpen, setSendRequestOpen] = useState(false);
  const [status, setStatus] = useState<TaskStatus | "ALL">("ALL");
  const [assignedToId, setAssignedToId] = useState("ALL");
  const [year, setYear] = useState(DEFAULT_YEAR);
  const [month, setMonth] = useState<number | "ALL">("ALL");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [myLayout, setMyLayout] = useState<MyTasksLayout>("cards");
  const [mySort, setMySort] = useState<MyTasksSort>("dueAsc");
  const [teamSort, setTeamSort] = useState<TeamTasksSort>("dueAsc");
  const [layoutReady, setLayoutReady] = useState(false);

  const reportYear = month === "ALL" ? DEFAULT_YEAR : year;
  const reportMonth = month === "ALL" ? DEFAULT_MONTH : month;

  const filters = useMemo(
    () => ({
      status: status === "ALL" ? undefined : status,
      assignedToId: assignedToId === "ALL" ? undefined : assignedToId,
      year: month === "ALL" ? undefined : year,
      month: month === "ALL" ? undefined : month,
    }),
    [assignedToId, month, status, year],
  );

  const myTasks = useMyTasks(isHod || activeTab !== "tasks" ? null : userId, filters);
  const teamTasks = useTeamTasks(isHod && activeTab === "tasks" ? userId : null, filters);
  const summary = useTaskSummary(
    isHod && activeTab === "tasks" ? userId : null,
    reportYear,
    reportMonth,
  );
  const teamMembers = useUsers(
    isHod && actor.user?.departmentId ? { departmentId: actor.user.departmentId } : undefined,
  );

  const listQuery = isHod ? teamTasks : myTasks;
  const tasks = listQuery.data ?? [];
  const mySortedTasks = useMemo(
    () => (isHod ? tasks : sortMyTasks(tasks, mySort)),
    [isHod, mySort, tasks],
  );
  const selectedInList = useMemo(
    () => tasks.find((row) => row.id === selectedId) ?? null,
    [selectedId, tasks],
  );
  const selectedFallback = useTask(
    selectedId && !selectedInList ? selectedId : null,
    userId,
  );
  const selected = selectedInList ?? selectedFallback.data ?? null;
  const employees = (teamMembers.data ?? []).filter(
    (user) => user.id !== userId && !isInactiveStaff(user),
  );

  useEffect(() => {
    if (!ready) return;
    if (!canAccessEmployeeSelfService(view)) router.replace("/");
  }, [ready, router, view]);

  useEffect(() => {
    setMyLayout(readMyTasksLayout());
    setMySort(readMyTasksSort());
    setTeamSort(readTeamTasksSort());
    setLayoutReady(true);
  }, []);

  useEffect(() => {
    if (assignFromUrl && isHod) setAssignOpen(true);
  }, [assignFromUrl, isHod]);

  const setLayout = (next: MyTasksLayout) => {
    setMyLayout(next);
    writeMyTasksLayout(next);
  };

  const setSort = (next: MyTasksSort) => {
    setMySort(next);
    writeMyTasksSort(next);
  };

  const setHodSort = (next: TeamTasksSort) => {
    setTeamSort(next);
    writeTeamTasksSort(next);
  };

  const setTab = (tab: WorkspaceTab) => {
    if (tab === "requests") router.push("/tasks?tab=requests");
    else router.push("/tasks");
  };

  const open = (row: TeamTask) => {
    router.push(`/tasks?id=${row.id}`);
  };

  const openGroup = (group: TaskGroup) => {
    router.push(`/tasks?id=${group.representative.id}`);
  };

  const taskGroups = useMemo(
    () => (isHod ? groupTeamTasks(tasks) : []),
    [isHod, tasks],
  );

  const openAssign = () => {
    setAssignOpen(true);
    if (selectedId) router.replace("/tasks");
  };

  const closeAssign = () => {
    setAssignOpen(false);
    if (assignFromUrl) router.replace("/tasks");
  };

  const downloadPdf = async () => {
    if (!summary.data) {
      toast.error("Summary is still loading");
      return;
    }
    setPdfBusy(true);
    try {
      await downloadTaskSummaryPdf({
        summary: summary.data,
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("PDF downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download PDF");
    } finally {
      setPdfBusy(false);
    }
  };

  if (!ready || !canAccessEmployeeSelfService(view)) return <TasksSkeleton />;

  const years = [DEFAULT_YEAR - 1, DEFAULT_YEAR, DEFAULT_YEAR + 1];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={actor.workspace.eyebrow}
        title={isHod ? "Team Tasks" : "My Tasks"}
      >
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "tasks" && (
            <RefreshingIndicator active={listQuery.isFetching && !listQuery.isLoading} />
          )}
          {isHod && activeTab === "tasks" && (
            <>
              <button
                type="button"
                onClick={() => void downloadPdf()}
                disabled={pdfBusy || summary.isLoading}
                className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted disabled:opacity-60"
              >
                <FileDown className="size-4" />
                {pdfBusy ? "Preparing…" : "Download PDF"}
              </button>
              <button
                type="button"
                onClick={openAssign}
                className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Plus className="size-4" />
                Assign task
              </button>
            </>
          )}
          {isHod && activeTab === "requests" && (
            <button
              type="button"
              onClick={() => setSendRequestOpen(true)}
              className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <SendHorizontal className="size-4" />
              Send request
            </button>
          )}
        </div>
      </PageHeader>

      {/* Sticks under the AppShell header (h-16) while the task list scrolls */}
      <div className="sticky top-16 z-20 -mx-6 mt-5 space-y-3 border-b border-slate-200/70 bg-background/95 px-6 py-3 backdrop-blur-md dark:border-border dark:bg-background/90 lg:-mx-8 lg:px-8">
        <div className="inline-flex rounded-xl border bg-card p-1">
          <TabButton
            active={activeTab === "tasks"}
            onClick={() => setTab("tasks")}
            label="Tasks"
            tone="bg-blue-600 text-white"
            bellCount={subTabCounts["tasks:tasks"] ?? 0}
          />
          <TabButton
            active={activeTab === "requests"}
            onClick={() => setTab("requests")}
            label="Requests"
            tone="bg-violet-600 text-white"
            bellCount={subTabCounts["tasks:requests"] ?? 0}
          />
        </div>

        {activeTab === "tasks" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskStatus | "ALL")}
                className={filterSelect}
                aria-label="Filter by status"
              >
                <option value="ALL">All statuses</option>
                {TASK_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {TASK_STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
              {isHod && (
                <select
                  value={assignedToId}
                  onChange={(event) => setAssignedToId(event.target.value)}
                  className={filterSelect}
                  aria-label="Filter by employee"
                >
                  <option value="ALL">All employees</option>
                  {employees.map((user) => (
                    <option key={user.id} value={user.id}>
                      {formatStaffCardName(user)}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={month}
                onChange={(event) =>
                  setMonth(event.target.value === "ALL" ? "ALL" : Number(event.target.value))
                }
                className={filterSelect}
                aria-label="Filter by month"
              >
                <option value="ALL">All months</option>
                {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>
                    {monthLabel(year, value).split(" ")[0]}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                disabled={month === "ALL"}
                className={cn(filterSelect, "disabled:opacity-50")}
                aria-label="Filter by year"
              >
                {years.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              {!isHod && (
                <select
                  value={mySort}
                  onChange={(event) => setSort(event.target.value as MyTasksSort)}
                  className={filterSelect}
                  aria-label="Sort tasks"
                >
                  {MY_TASKS_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      Sort · {option.label}
                    </option>
                  ))}
                </select>
              )}
              {isHod && (
                <select
                  value={teamSort}
                  onChange={(event) => setHodSort(event.target.value as TeamTasksSort)}
                  className={filterSelect}
                  aria-label="Sort team tasks"
                >
                  {TEAM_TASKS_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      Sort · {option.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isHod && layoutReady && (
                <div
                  className="hidden md:inline-flex rounded-xl border border-slate-200/80 bg-white/90 p-1 dark:border-border dark:bg-card/90"
                  role="group"
                  aria-label="My Tasks layout"
                >
                  <LayoutToggle
                    active={myLayout === "cards"}
                    onClick={() => setLayout("cards")}
                    icon={LayoutGrid}
                    label="Cards"
                  />
                  <LayoutToggle
                    active={myLayout === "table"}
                    onClick={() => setLayout("table")}
                    icon={Table2}
                    label="Table"
                  />
                </div>
              )}
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                {isHod
                  ? `${taskGroups.length} task group${taskGroups.length === 1 ? "" : "s"} · ${tasks.length} assignment${tasks.length === 1 ? "" : "s"}`
                  : `${tasks.length} task${tasks.length === 1 ? "" : "s"}`}
                {month === "ALL"
                  ? ` · PDF uses ${monthLabel(reportYear, reportMonth)}`
                  : ` · ${monthLabel(year, month)}`}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 space-y-5">
      {activeTab === "requests" && userId ? (
        <InterDeptRequestsPanel
          userId={userId}
          isHod={isHod}
          departmentId={actor.user?.departmentId ?? null}
          selectedRequestId={selectedRequestId}
          onOpenRequest={(id) => router.push(`/tasks?tab=requests&request=${id}`)}
          onCloseRequest={() => router.push("/tasks?tab=requests")}
        />
      ) : (
        <>
          {isHod && <TaskSummaryCards data={summary.data} loading={summary.isLoading} />}

          {!userId ? (
            <p className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 text-sm text-slate-500 dark:border-border dark:bg-card/90">
              Sign-in identity is still loading.
            </p>
          ) : isHod ? (
            <TaskTable
              tasks={tasks}
              loading={listQuery.isLoading}
              error={listQuery.isError}
              showAssignee
              groupByAssignment
              listSort={teamSort}
              showRelativeDue
              emptyTitle="No team tasks found"
              emptyHint="Assign a task to a department employee to see it here."
              onOpen={open}
              onOpenGroup={openGroup}
            />
          ) : (
            <>
              {/* Mobile (&lt; md): always Cards; toggle is hidden */}
              <div className="md:hidden">
                <MyTasksCards
                  tasks={mySortedTasks}
                  loading={listQuery.isLoading || !layoutReady}
                  error={listQuery.isError}
                  emptyTitle="No tasks assigned"
                  emptyHint="Tasks assigned by your HOD will appear here."
                  onOpen={open}
                />
              </div>
              {/* Tablet + desktop: respect Cards / Table toggle */}
              <div className="hidden md:block">
                {myLayout === "cards" ? (
                  <MyTasksCards
                    tasks={mySortedTasks}
                    loading={listQuery.isLoading || !layoutReady}
                    error={listQuery.isError}
                    emptyTitle="No tasks assigned"
                    emptyHint="Tasks assigned by your HOD will appear here."
                    onOpen={open}
                  />
                ) : (
                  <TaskTable
                    tasks={mySortedTasks}
                    loading={listQuery.isLoading || !layoutReady}
                    error={listQuery.isError}
                    preserveOrder
                    showRelativeDue
                    emptyTitle="No tasks assigned"
                    emptyHint="Tasks assigned by your HOD will appear here."
                    onOpen={open}
                  />
                )}
              </div>
            </>
          )}

          {userId && (
            <TaskDrawer
              task={selected}
              actorUserId={userId}
              mode={isHod ? "team" : "own"}
              departmentId={actor.user?.departmentId ?? null}
              onClose={() => router.push("/tasks")}
              onSelectAssignee={(taskId) => router.push(`/tasks?id=${taskId}`)}
            />
          )}
        </>
      )}
      </div>

      {isHod && userId && (
        <>
          <AssignTaskDialog
            open={assignOpen}
            hodUserId={userId}
            departmentId={actor.user?.departmentId ?? null}
            onClose={closeAssign}
          />
          <SendInterDeptRequestDialog
            open={sendRequestOpen}
            hodUserId={userId}
            onClose={() => setSendRequestOpen(false)}
          />
        </>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  tone,
  bellCount = 0,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone: string;
  bellCount?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-all",
        active ? tone : "text-slate-600 hover:bg-muted dark:text-slate-300",
      )}
    >
      {label}
      <TabNotificationBell count={bellCount} variant="inline" />
    </button>
  );
}

function LayoutToggle({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof LayoutGrid;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer",
        active
          ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
          : "text-slate-500 hover:bg-muted hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}

function TasksSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
      <div className="grid gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
