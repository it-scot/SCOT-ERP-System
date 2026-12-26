"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DoorOpen,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { resolveAssetTypeIcon } from "@/components/erp/assets/asset-type-icon";
import {
  EmployeeAssetsDrawer,
  type EmployeeAssignmentRow,
} from "@/components/erp/assets/EmployeeAssetsDrawer";
import { ReturnToStockDialog } from "@/components/erp/assets/ReturnToStockDialog";
import { StaffAvatar } from "@/components/erp/staff/StaffAvatar";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import {
  formatAssetDateTime,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
} from "@/lib/assets";
import { formatStaffCardName } from "@/lib/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;

const assetTypeIcon = resolveAssetTypeIcon;

type DepartmentGroup = {
  departmentId: string;
  name: string;
  code: string | null;
  rows: AssetAssignment[];
};

type RoomGroup = {
  classroomId: string;
  name: string;
  location: string;
  rows: AssetAssignment[];
};

const roomCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function AssetAssignmentsPanel({
  assignments,
  assets,
  loading,
  error,
  scope,
  onOpen,
  onAssign,
  onHandover,
  onReturnEmployee,
  onClearance,
}: {
  assignments: AssetAssignment[];
  assets: Asset[];
  loading: boolean;
  error: boolean;
  scope: AssetCategory;
  onOpen: (assetId: string) => void;
  onAssign: () => void;
  onHandover: (userId: string) => void;
  onReturnEmployee: (userId: string) => void;
  onClearance: (userId: string) => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const stockPoolLabel = scope === "IT" ? "Stock - DI" : "Stock - Admin";
  const actor = useDashboardActor();
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [openDeptId, setOpenDeptId] = useState<string | null>(null);
  const [openRoomId, setOpenRoomId] = useState<string | null>(null);
  const [returningAssignment, setReturningAssignment] = useState<AssetAssignment | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const assetById = useMemo(
    () => new Map(assets.map((item) => [item.id, item])),
    [assets],
  );
  const userById = useMemo(
    () => new Map((usersQuery.data ?? []).map((user) => [user.id, user])),
    [usersQuery.data],
  );

  const scopedActive = useMemo(() => {
    return assignments.filter((row) => {
      if (row.returnedAt) return false;
      const asset = assetById.get(row.assetId);
      return (row.asset?.category ?? asset?.category) === scope;
    });
  }, [assetById, assignments, scope]);

  const employeeRows = useMemo(() => {
    const byUser = new Map<string, EmployeeAssignmentRow>();

    for (const row of scopedActive) {
      if (!row.userId) continue;
      const existing = byUser.get(row.userId);
      if (existing) {
        existing.assignments.push(row);
        continue;
      }
      const staff = userById.get(row.userId);
      byUser.set(row.userId, {
        userId: row.userId,
        fullName: formatStaffCardName({
          fullName: row.user?.fullName ?? staff?.fullName ?? "Unknown staff",
          firstName: row.user?.firstName ?? staff?.firstName,
          lastName: row.user?.lastName ?? staff?.lastName,
        }),
        employeeId: row.user?.employeeId ?? staff?.employeeId ?? null,
        email: row.user?.email ?? staff?.email ?? null,
        departmentName:
          row.user?.department?.name ?? staff?.department?.name ?? null,
        profileImageUrl: staff?.profileImageUrl ?? null,
        assignments: [row],
      });
    }

    return Array.from(byUser.values()).sort((a, b) => {
      const byCount = b.assignments.length - a.assignments.length;
      if (byCount !== 0) return byCount;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [scopedActive, userById]);

  const departmentGroups = useMemo(() => {
    const holdings = scopedActive.filter((row) => row.departmentId && !row.userId);
    const byDept = new Map<string, DepartmentGroup>();

    for (const row of holdings) {
      const id = row.departmentId!;
      const existing = byDept.get(id);
      if (existing) {
        existing.rows.push(row);
        continue;
      }
      byDept.set(id, {
        departmentId: id,
        name: row.department?.name ?? "Department",
        code: row.department?.code ?? null,
        rows: [row],
      });
    }

    const q = debouncedSearch.trim().toLowerCase();
    return Array.from(byDept.values())
      .filter((group) => {
        if (departmentId !== "ALL" && group.departmentId !== departmentId) {
          return false;
        }
        if (!q) return true;
        if (`${group.name} ${group.code ?? ""}`.toLowerCase().includes(q)) return true;
        return group.rows.some((row) => {
          const asset = assetById.get(row.assetId);
          return `${row.asset?.assetCode ?? asset?.assetCode ?? ""} ${row.asset?.name ?? asset?.name ?? ""} ${asset?.type ?? ""}`
            .toLowerCase()
            .includes(q);
        });
      })
      .map((group) => ({
        ...group,
        rows: [...group.rows].sort((a, b) =>
          (a.asset?.assetCode ?? "").localeCompare(b.asset?.assetCode ?? ""),
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assetById, debouncedSearch, departmentId, scopedActive]);

  const roomGroups = useMemo(() => {
    const holdings = scopedActive.filter(
      (row) => row.classroomId && !row.userId && !row.departmentId,
    );
    const byRoom = new Map<string, RoomGroup>();

    for (const row of holdings) {
      const id = row.classroomId!;
      const existing = byRoom.get(id);
      if (existing) {
        existing.rows.push(row);
        continue;
      }
      byRoom.set(id, {
        classroomId: id,
        name: row.classroom?.name ?? "Room",
        location: row.classroom?.location ?? "Campus",
        rows: [row],
      });
    }

    const q = debouncedSearch.trim().toLowerCase();
    return Array.from(byRoom.values())
      .filter((group) => {
        if (!q) return true;
        if (`${group.name} ${group.location}`.toLowerCase().includes(q)) return true;
        return group.rows.some((row) => {
          const asset = assetById.get(row.assetId);
          return `${row.asset?.assetCode ?? asset?.assetCode ?? ""} ${row.asset?.name ?? asset?.name ?? ""} ${asset?.type ?? ""}`
            .toLowerCase()
            .includes(q);
        });
      })
      .map((group) => ({
        ...group,
        rows: [...group.rows].sort((a, b) =>
          (a.asset?.assetCode ?? "").localeCompare(b.asset?.assetCode ?? ""),
        ),
      }))
      .sort((a, b) => {
        const byLoc = roomCollator.compare(a.location, b.location);
        return byLoc !== 0 ? byLoc : roomCollator.compare(a.name, b.name);
      });
  }, [assetById, debouncedSearch, scopedActive]);

  const filteredEmployees = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return employeeRows.filter((row) => {
      if (departmentId !== "ALL") {
        const staff = userById.get(row.userId);
        const dept =
          staff?.departmentId ??
          row.assignments[0]?.user?.department?.id ??
          null;
        if (dept !== departmentId) return false;
      }
      if (!q) return true;
      return `${row.fullName} ${row.employeeId ?? ""} ${row.email ?? ""} ${row.departmentName ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [debouncedSearch, departmentId, employeeRows, userById]);

  const pageCount = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagedEmployees = filteredEmployees.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const rangeStart =
    filteredEmployees.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, filteredEmployees.length);

  const selectedEmployee =
    employeeRows.find((row) => row.userId === selectedUserId) ?? null;

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, departmentId]);

  useEffect(() => {
    if (selectedUserId && !employeeRows.some((row) => row.userId === selectedUserId)) {
      setSelectedUserId(null);
    }
  }, [employeeRows, selectedUserId]);

  const toggleDepartment = (id: string) => {
    setOpenDeptId((prev) => (prev === id ? null : id));
  };

  const toggleRoom = (id: string) => {
    setOpenRoomId((prev) => (prev === id ? null : id));
  };

  const dataLoading = loading || usersQuery.isLoading;
  const totalDeptAssets = departmentGroups.reduce((sum, group) => sum + group.rows.length, 0);
  const totalRoomAssets = roomGroups.reduce((sum, group) => sum + group.rows.length, 0);

  if (dataLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-12 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="font-sans text-sm font-medium text-rose-800 dark:text-rose-300">
          Could not load assignments
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employee, department, room, or building…"
            className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-xs outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
          disabled={departmentsQuery.isLoading}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 sm:w-auto sm:max-w-[200px]"
          aria-label="Filter by department"
        >
          <option value="ALL">All Departments</option>
          {(departmentsQuery.data ?? [])
            .filter((department) => department.isActive)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
        </select>
        <div className="ml-auto flex flex-wrap items-center gap-2 sm:ml-0">
          <ToolbarButton icon={Plus} label="Assign asset" onClick={onAssign} primary />
        </div>
      </div>

      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Users className="size-4 text-steel" />
            Employees with {noun} assets
          </h3>
          <p className="mt-0.5 font-sans text-xs text-slate-500">
            {filteredEmployees.length} employee{filteredEmployees.length === 1 ? "" : "s"} ·{" "}
            {PAGE_SIZE} per page · open a row to Record Returns / Handover / Clearance.
          </p>
        </div>

        {filteredEmployees.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center dark:border-border dark:bg-card/70">
            <Users className="mx-auto size-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
              No employees match these filters
            </p>
            <p className="mt-1 font-sans text-xs text-slate-500">
              Assign a {noun} asset to get started.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md md:block dark:border-border dark:bg-card/90">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/80 dark:border-border dark:bg-muted/40">
                      <th className="px-4 py-3 font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Employee
                      </th>
                      <th className="px-4 py-3 font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Department
                      </th>
                      <th className="px-4 py-3 font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Assets assigned
                      </th>
                      <th className="px-4 py-3 text-right font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEmployees.map((row) => (
                      <tr
                        key={row.userId}
                        onClick={() => setSelectedUserId(row.userId)}
                        className={cn(
                          "cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-muted/40 dark:border-border/60 dark:hover:bg-muted/30",
                          selectedUserId === row.userId &&
                            "bg-blue-50/60 dark:bg-primary/10",
                        )}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <StaffAvatar
                              name={row.fullName}
                              imageUrl={row.profileImageUrl}
                              size="sm"
                              className="bg-gradient-to-br from-[#071b3c] to-[#224c94] text-white dark:text-white"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {row.fullName}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                {row.employeeId ? `ID ${row.employeeId}` : "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-sans text-sm text-slate-700 dark:text-slate-300">
                          {row.departmentName ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex min-w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                            {row.assignments.length}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedUserId(row.userId);
                            }}
                            className="btn-outline inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                          >
                            <Eye className="size-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile compact list */}
            <div className="space-y-2 md:hidden">
              {pagedEmployees.map((row) => (
                <button
                  key={row.userId}
                  type="button"
                  onClick={() => setSelectedUserId(row.userId)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-3 text-left shadow-sm backdrop-blur-md transition-colors hover:bg-muted/40 dark:border-border dark:bg-card/90",
                    selectedUserId === row.userId &&
                      "border-steel/40 bg-blue-50/50 dark:border-primary/40 dark:bg-primary/10",
                  )}
                >
                  <StaffAvatar
                    name={row.fullName}
                    imageUrl={row.profileImageUrl}
                    size="sm"
                    className="bg-gradient-to-br from-[#071b3c] to-[#224c94] text-white dark:text-white"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.fullName}
                    </p>
                    <p className="mt-0.5 truncate font-sans text-xs text-slate-500">
                      {row.departmentName ?? "No department"}
                      {row.employeeId ? ` · ID ${row.employeeId}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex min-w-8 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                    {row.assignments.length}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-sans text-xs text-slate-500">
                Showing {rangeStart}–{rangeEnd} of {filteredEmployees.length}
              </p>
              {pageCount > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs disabled:opacity-50 cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5" />
                    Previous
                  </button>
                  <span className="font-sans text-xs text-slate-500">
                    {currentPage} / {pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= pageCount}
                    onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                    className="btn-outline inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs disabled:opacity-50 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {departmentGroups.length > 0 && (
        <section className="space-y-3 pt-1">
          <div>
            <h3 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              <Building2 className="size-4 text-steel" />
              Department holdings
            </h3>
            <p className="mt-0.5 font-sans text-xs text-slate-500">
              {totalDeptAssets} {noun} asset{totalDeptAssets === 1 ? "" : "s"} across{" "}
              {departmentGroups.length} department{departmentGroups.length === 1 ? "" : "s"} ·
              expand a department to inspect or return to {stockPoolLabel}
            </p>
          </div>

          <div className="space-y-2">
            {departmentGroups.map((group) => {
              const isOpen = openDeptId === group.departmentId;
              return (
                <div
                  key={group.departmentId}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
                >
                  <button
                    type="button"
                    onClick={() => toggleDepartment(group.departmentId)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-card text-steel dark:border-border">
                        <Building2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {group.name}
                        </p>
                        {group.code && (
                          <p className="font-mono text-[11px] text-slate-500">{group.code}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-card px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-border dark:text-slate-300">
                        <ClipboardList className="size-3" />
                        {group.rows.length}
                      </span>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.2 }}
                        className="grid size-7 place-items-center rounded-md text-slate-500"
                      >
                        <ChevronDown className="size-4" />
                      </motion.span>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1.5 border-t border-slate-200/80 px-3 py-3 dark:border-border">
                          {group.rows.map((row) => {
                            const asset = assetById.get(row.assetId);
                            const type = asset?.type ?? "";
                            const Icon = assetTypeIcon(type);
                            return (
                              <div
                                key={row.id}
                                className="flex flex-wrap items-center gap-2 rounded-xl border border-transparent px-2 py-2 transition-colors hover:border-slate-200/80 hover:bg-muted/50 sm:flex-nowrap dark:hover:border-border"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpen(row.assetId)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
                                    <Icon className="size-3.5" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                                      <span className="font-mono text-xs text-slate-500">
                                        {row.asset?.assetCode ?? asset?.assetCode}
                                      </span>
                                      <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                                        ·
                                      </span>
                                      {row.asset?.name ?? asset?.name}
                                    </p>
                                    <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                                      {type || "Asset"} · Issued{" "}
                                      {formatAssetDateTime(row.assignedAt)}
                                    </p>
                                  </div>
                                  {row.isTemporary && <StatusPill status="Temporary" />}
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5 pl-11 sm:pl-0">
                                  {actor.user?.id && (
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setReturningAssignment(row);
                                      }}
                                      title={`Return to ${stockPoolLabel}`}
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-xs font-medium text-violet-800 transition-colors hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200 dark:hover:bg-violet-950/70 cursor-pointer"
                                    >
                                      <RotateCcw className="size-3.5" />
                                      <span>Return to {stockPoolLabel}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onOpen(row.assetId)}
                                    aria-label="Inspect asset"
                                    className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-muted hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  >
                                    <ChevronRight className="size-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {roomGroups.length > 0 && (
        <section className="space-y-3 pt-1">
          <div>
            <h3 className="flex items-center gap-2 font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              <DoorOpen className="size-4 text-steel" />
              Room holdings
            </h3>
            <p className="mt-0.5 font-sans text-xs text-slate-500">
              {totalRoomAssets} {noun} asset{totalRoomAssets === 1 ? "" : "s"} across{" "}
              {roomGroups.length} room{roomGroups.length === 1 ? "" : "s"} · expand a room
              to inspect or return to {stockPoolLabel}
            </p>
          </div>

          <div className="space-y-2">
            {roomGroups.map((group) => {
              const isOpen = openRoomId === group.classroomId;
              return (
                <div
                  key={group.classroomId}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90"
                >
                  <button
                    type="button"
                    onClick={() => toggleRoom(group.classroomId)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-card text-steel dark:border-border">
                        <DoorOpen className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {group.name}
                        </p>
                        <p className="font-sans text-[11px] text-slate-500">
                          {group.location}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-card px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-border dark:text-slate-300">
                        <ClipboardList className="size-3" />
                        {group.rows.length}
                      </span>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.2 }}
                        className="grid size-7 place-items-center rounded-md text-slate-500"
                      >
                        <ChevronDown className="size-4" />
                      </motion.span>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="room-content"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1.5 border-t border-slate-200/80 px-3 py-3 dark:border-border">
                          {group.rows.map((row) => {
                            const asset = assetById.get(row.assetId);
                            const type = asset?.type ?? "";
                            const Icon = assetTypeIcon(type);
                            return (
                              <div
                                key={row.id}
                                className="flex flex-wrap items-center gap-2 rounded-xl border border-transparent px-2 py-2 transition-colors hover:border-slate-200/80 hover:bg-muted/50 sm:flex-nowrap dark:hover:border-border"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpen(row.assetId)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                                >
                                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-border dark:bg-muted/40 dark:text-slate-300">
                                    <Icon className="size-3.5" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-sans text-sm font-medium text-slate-900 dark:text-slate-100">
                                      <span className="font-mono text-xs text-slate-500">
                                        {row.asset?.assetCode ?? asset?.assetCode}
                                      </span>
                                      <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                                        ·
                                      </span>
                                      {row.asset?.name ?? asset?.name}
                                    </p>
                                    <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                                      {type || "Asset"} · Issued{" "}
                                      {formatAssetDateTime(row.assignedAt)}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5 pl-11 sm:pl-0">
                                  {actor.user?.id && (
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setReturningAssignment(row);
                                      }}
                                      title={`Return to ${stockPoolLabel}`}
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-xs font-medium text-violet-800 transition-colors hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200 dark:hover:bg-violet-950/70 cursor-pointer"
                                    >
                                      <RotateCcw className="size-3.5" />
                                      <span>Return to {stockPoolLabel}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onOpen(row.assetId)}
                                    aria-label="Inspect asset"
                                    className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-muted hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  >
                                    <ChevronRight className="size-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {actor.user?.id && (
        <ReturnToStockDialog
          open={Boolean(returningAssignment)}
          assignment={returningAssignment}
          asset={
            returningAssignment ? assetById.get(returningAssignment.assetId) ?? null : null
          }
          scope={scope}
          actorUserId={actor.user.id}
          onClose={() => setReturningAssignment(null)}
        />
      )}

      <EmployeeAssetsDrawer
        employee={selectedEmployee}
        assets={assets}
        scope={scope}
        onClose={() => setSelectedUserId(null)}
        onOpenAsset={onOpen}
        onRecordReturn={() => {
          if (!selectedEmployee) return;
          onReturnEmployee(selectedEmployee.userId);
          setSelectedUserId(null);
        }}
        onHandover={() => {
          if (!selectedEmployee) return;
          onHandover(selectedEmployee.userId);
          setSelectedUserId(null);
        }}
        onClearance={() => {
          if (!selectedEmployee) return;
          onClearance(selectedEmployee.userId);
          setSelectedUserId(null);
        }}
      />
    </div>
  );
}

function ToolbarButton({
  icon: Icon,
  label,
  onClick,
  primary,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all hover:scale-[1.02] active:scale-[0.98]",
        primary ? "btn-primary" : "btn-outline",
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}
