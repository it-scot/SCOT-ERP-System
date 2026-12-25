"use client";

import { Download, LayoutGrid, Plus, Search, Table2, Upload, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { StaffProfileDrawer } from "@/components/erp/StaffProfileDrawer";
import { ProfileImagePreview } from "@/components/erp/staff/ProfileImagePreview";
import { StaffAvatar } from "@/components/erp/staff/StaffAvatar";
import { StaffCards } from "@/components/erp/staff/StaffCards";
import { StaffFormDialog } from "@/components/erp/staff/StaffFormDialog";
import { StaffImportDialog } from "@/components/erp/staff/StaffImportDialog";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import {
  useCreateUser,
  useDeleteUser,
  useReactivateUser,
  useUpdateUser,
  useUser,
  useUsersPage,
} from "@/hooks/use-users";
import { canManageStaff, isAdminDashboard } from "@/lib/dashboard-view";
import {
  fetchUsers,
  formatStaffCardName,
  INACTIVE_EMPLOYMENT_STATUSES,
  isInactiveStaff,
  ROLE_LABELS,
  STAFF_FORM_STATUS_OPTIONS,
  STATUS_LABELS,
  type EmploymentStatus,
  type Role,
  type UserListItem,
} from "@/lib/users";
import { exportStaffSummaryToExcel } from "@/lib/staff-import";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const CARDS_PAGE_SIZE = 12;
const TABLE_PAGE_SIZE = 10;
const roleBadge: Record<Role, string> = {
  EMPLOYEE:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  HOD: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  DEPUTY_HOD:
    "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800",
  HR: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  ADMIN_LOGISTICS:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  DI: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  COO: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  CEO: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  CFO: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  CAO: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
};

type SortKey = "fullName" | "role" | "department" | "email";
type StaffLayout = "cards" | "table";

export function StaffDirectory() {
  const { view } = useDashboardView();
  const canManage = canManageStaff(view);
  const canViewDeleted = isAdminDashboard(view);
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("all");
  const [statusFilter, setStatusFilter] = useState<EmploymentStatus | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("fullName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [layout, setLayout] = useState<StaffLayout>("cards");
  const [showDeleted, setShowDeleted] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ name: string; imageUrl?: string | null } | null>(
    null,
  );

  const pageSize = layout === "cards" ? CARDS_PAGE_SIZE : TABLE_PAGE_SIZE;
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const { data: departments = [] } = useDepartments();
  const usersQuery = useUsersPage({
    search: debouncedSearch || undefined,
    departmentId: departmentId === "all" ? undefined : departmentId,
    status: statusFilter === "all" ? undefined : statusFilter,
    includeInactive: Boolean(canViewDeleted && showDeleted),
    page,
    limit: pageSize,
  });
  const detailQuery = useUser(selectedId);
  const editQuery = useUser(editingId);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser(editingId);
  const deleteUser = useDeleteUser();
  const reactivateUser = useReactivateUser();

  const pageItems = usersQuery.data?.items ?? [];
  const totalStaff = usersQuery.data?.total ?? pageItems.length;
  const pageCount = Math.max(1, usersQuery.data?.pageCount ?? 1);
  const currentPage = Math.min(page, pageCount);

  const statusOptions = useMemo(() => {
    const base =
      canViewDeleted && showDeleted
        ? STAFF_FORM_STATUS_OPTIONS
        : STAFF_FORM_STATUS_OPTIONS.filter((s) => !INACTIVE_EMPLOYMENT_STATUSES.includes(s));
    const extras = new Set<EmploymentStatus>();
    for (const user of pageItems) {
      if (
        !base.includes(user.status) &&
        ((canViewDeleted && showDeleted) || !isInactiveStaff(user))
      ) {
        extras.add(user.status);
      }
    }
    return [...base, ...extras];
  }, [canViewDeleted, showDeleted, pageItems]);

  const sorted = useMemo(() => {
    const copy = [...pageItems];
    copy.sort((a, b) => {
      const inactiveDelta = Number(isInactiveStaff(a)) - Number(isInactiveStaff(b));
      if (inactiveDelta !== 0) return inactiveDelta;
      const left =
        sortKey === "department" ? (a.department?.name ?? "") : String(a[sortKey] ?? "");
      const right =
        sortKey === "department" ? (b.department?.name ?? "") : String(b[sortKey] ?? "");
      return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
    });
    return copy;
  }, [pageItems, sortDir, sortKey]);

  const pageRows = sorted;
  const selected =
    pageRows.find((row) => row.id === selectedId) ??
    (detailQuery.data?.id === selectedId ? detailQuery.data : undefined);
  const selectedIsDeleted = selected ? isInactiveStaff(selected) : false;
  const canManageSelected = canManage && !selectedIsDeleted;
  const canReactivateSelected = canManage && selectedIsDeleted;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const openPreview = (user: UserListItem) => {
    setPreview({
      name: formatStaffCardName(user),
      imageUrl: user.profileImageUrl ?? detailQuery.data?.profileImageUrl,
    });
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows = await fetchUsers({
        search: debouncedSearch || undefined,
        departmentId: departmentId === "all" ? undefined : departmentId,
        status: statusFilter === "all" ? undefined : statusFilter,
        includeInactive: Boolean(canViewDeleted && showDeleted),
      });
      if (rows.length === 0) {
        toast.info("No staff records to export");
        return;
      }
      await exportStaffSummaryToExcel(rows);
      toast.success(`Exported ${rows.length} staff record${rows.length === 1 ? "" : "s"}`);
    } catch {
      toast.error("Could not export staff data");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="People" title={canManage ? "Staff Management" : "Staff Directory"}>
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
          <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
            {usersQuery.isLoading ? "Loading…" : `${totalStaff} staff`}
          </span>
          {(canManage || canViewDeleted) && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              {canViewDeleted && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExport()}
                  className={cn(
                    "btn-outline inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 sm:w-auto cursor-pointer",
                    !canManage && "col-span-2 sm:col-span-1",
                  )}
                >
                  <Download className="size-3.5 shrink-0" />
                  {exporting ? "Exporting…" : "Export Staff"}
                </button>
              )}
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="btn-outline inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] sm:w-auto cursor-pointer"
                  >
                    <Upload className="size-3.5 shrink-0" />
                    Import Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setFormOpen(true);
                    }}
                    className="btn-primary col-span-2 inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] sm:col-span-1 sm:w-auto cursor-pointer"
                  >
                    <Plus className="size-3.5 shrink-0" />
                    Add staff
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </PageHeader>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-border">
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full max-w-sm">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by name or email…"
                className="h-9 w-full rounded-lg border bg-card pr-3 pl-9 font-sans text-sm text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:text-slate-300"
              />
            </div>
            <Select
              value={departmentId}
              onValueChange={(value) => {
                setDepartmentId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full bg-card sm:w-56">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All departments</SelectItem>
                {departments.map((department) => (
                  <SelectItem key={department.id} value={department.id}>
                    {department.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as EmploymentStatus | "all");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full bg-card sm:w-44">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {statusOptions.map((status) => (
                  <SelectItem key={status} value={status}>
                    {STATUS_LABELS[status] ?? status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canViewDeleted && (
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200/80 bg-card px-3 font-sans text-xs text-slate-600 dark:border-border dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showDeleted}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setShowDeleted(checked);
                    if (
                      !checked &&
                      statusFilter !== "all" &&
                      INACTIVE_EMPLOYMENT_STATUSES.includes(statusFilter)
                    ) {
                      setStatusFilter("all");
                    }
                    setPage(1);
                  }}
                  className="size-3.5 rounded border-slate-300 text-navy accent-[#071b3c] dark:border-border dark:accent-[#f4b700]"
                />
                Show deleted
              </label>
            )}
          </div>

          <div
            className="hidden shrink-0 md:inline-flex rounded-xl border border-slate-200/80 bg-muted/40 p-1 dark:border-border dark:bg-muted/30"
            role="group"
            aria-label="Staff list layout"
          >
            <LayoutToggle
              active={layout === "cards"}
              onClick={() => {
                setLayout("cards");
                setPage(1);
              }}
              icon={LayoutGrid}
              label="Cards"
            />
            <LayoutToggle
              active={layout === "table"}
              onClick={() => {
                setLayout("table");
                setPage(1);
              }}
              icon={Table2}
              label="Table"
            />
          </div>
        </div>

        {usersQuery.isLoading ? (
          <LoadingState layout={layout} />
        ) : usersQuery.isError ? (
          <p className="p-10 text-center font-sans text-sm text-slate-500 dark:text-slate-400">
            Could not load staff. Try again in a moment.
          </p>
        ) : pageRows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-12 text-center">
            <Users className="size-8 text-slate-400 dark:text-slate-500" />
            <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-300">No staff found</p>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              Try a different name, email, department, or status.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile: always cards */}
            <div className="md:hidden">
              <StaffCards
                users={pageRows}
                onOpen={(user) => setSelectedId(user.id)}
                onPreview={openPreview}
              />
            </div>

            {/* Tablet + desktop: Cards / Table toggle */}
            <div className="hidden md:block">
              {layout === "cards" ? (
                <StaffCards
                  users={pageRows}
                  onOpen={(user) => setSelectedId(user.id)}
                  onPreview={openPreview}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full font-sans text-sm text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-50/90 text-left text-[11px] tracking-wider text-slate-500 uppercase dark:bg-muted/40 dark:text-slate-400">
                      <tr className="border-b border-slate-200/80 dark:border-border">
                        {(
                          [
                            ["fullName", "Name"],
                            ["role", "Role"],
                            ["department", "Department"],
                            ["email", "Email"],
                          ] as const
                        ).map(([key, label]) => (
                          <th key={key} className="px-4 py-3 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort(key)}
                              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              {label}
                              {sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((user) => {
                        const deleted = isInactiveStaff(user);
                        return (
                          <tr
                            key={user.id}
                            onClick={() => setSelectedId(user.id)}
                            className={cn(
                              "cursor-pointer border-b border-slate-100 last:border-0 transition-colors dark:border-border/60",
                              deleted
                                ? "bg-slate-50/80 opacity-80 hover:bg-slate-100/80 dark:bg-muted/20 dark:hover:bg-muted/35"
                                : "hover:bg-slate-50/80 dark:hover:bg-muted/30",
                            )}
                          >
                            <td className="px-4 py-3">
                              <NameCell user={user} onPreview={() => openPreview(user)} />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {deleted && (
                                  <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                                    Deleted
                                  </span>
                                )}
                                <RoleBadge role={user.role} />
                              </div>
                            </td>
                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                              {user.department?.name ?? "Unassigned"}
                            </td>
                            <td className="px-4 py-3">{user.email}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-3 font-sans text-xs text-slate-500 dark:border-border dark:text-slate-400">
              <span>
                Page {currentPage} of {pageCount}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  className="btn-outline rounded-lg px-3 py-1.5 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                  className="btn-outline rounded-lg px-3 py-1.5 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <StaffProfileDrawer
        user={selected ?? null}
        detail={detailQuery.data}
        loading={detailQuery.isLoading}
        canManage={Boolean(selected && canManageSelected)}
        canReactivate={Boolean(selected && canReactivateSelected)}
        deleting={deleteUser.isPending}
        reactivating={reactivateUser.isPending}
        onEdit={
          selected && canManageSelected
            ? () => {
                setEditingId(selected.id);
                setFormOpen(true);
              }
            : undefined
        }
        onDelete={
          selected && canManageSelected
            ? (status) =>
                deleteUser
                  .mutateAsync({ id: selected.id, actorRole: view, status })
                  .then(() => {
                    setSelectedId(null);
                  })
                  .catch(() => undefined)
            : undefined
        }
        onReactivate={
          selected && canReactivateSelected
            ? (status) =>
                reactivateUser
                  .mutateAsync({ id: selected.id, actorRole: view, status })
                  .then(() => {
                    setShowDeleted(false);
                    setSelectedId(null);
                  })
                  .catch(() => undefined)
            : undefined
        }
        onPreviewPhoto={() => {
          if (!selected) return;
          setPreview({
            name: formatStaffCardName(selected),
            imageUrl:
              detailQuery.data?.profileImageUrl ?? selected.profileImageUrl,
          });
        }}
        onClose={() => setSelectedId(null)}
      />

      {canManage && (
        <>
          <StaffFormDialog
            open={formOpen}
            onOpenChange={(open) => {
              setFormOpen(open);
              if (!open) setEditingId(null);
            }}
            actorView={view}
            editing={editQuery.data}
            saving={createUser.isPending || updateUser.isPending}
            onCreate={(payload) => createUser.mutateAsync(payload)}
            onUpdate={(payload) => updateUser.mutateAsync(payload)}
          />
          <StaffImportDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            actorRole={view}
          />
        </>
      )}

      <ProfileImagePreview
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
        name={preview?.name ?? ""}
        imageUrl={preview?.imageUrl}
      />
    </div>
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

function NameCell({
  user,
  onPreview,
}: {
  user: UserListItem;
  onPreview: () => void;
}) {
  const displayName = formatStaffCardName(user);
  const deleted = isInactiveStaff(user);
  return (
    <div className="flex items-center gap-3">
      <span
        role="button"
        tabIndex={0}
        onClick={(event) => {
          event.stopPropagation();
          onPreview();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            onPreview();
          }
        }}
        className={cn(
          "shrink-0 rounded-full ring-offset-background transition-transform hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
          deleted && "grayscale",
        )}
        aria-label={`Preview photo of ${displayName}`}
      >
        <StaffAvatar
          name={displayName}
          imageUrl={user.profileImageUrl}
          size="sm"
          alt=""
        />
      </span>
      <div className="min-w-0">
        <div
          className={cn(
            "truncate font-medium",
            deleted
              ? "text-slate-500 line-through dark:text-slate-400"
              : "text-slate-900 dark:text-slate-100",
          )}
        >
          {displayName}
        </div>
        <div className="truncate font-sans text-xs text-slate-500 dark:text-slate-400">
          {user.employeeId ?? "No employee ID"}
        </div>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: Role }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-3 py-1 text-xs font-medium",
        roleBadge[role],
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

function LoadingState({ layout }: { layout: StaffLayout }) {
  if (layout === "cards") {
    return (
      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
