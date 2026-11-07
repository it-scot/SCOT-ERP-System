"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  EmployeeAssetsDrawer,
  type EmployeeAssignmentRow,
} from "@/components/erp/assets/EmployeeAssetsDrawer";
import { StatusPill } from "@/components/erp/StatusPill";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import {
  formatAssetDateTime,
  type Asset,
  type AssetAssignment,
  type AssetCategory,
} from "@/lib/assets";
import { cn } from "@/lib/utils";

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
  onHandover: () => void;
  onReturnEmployee: (userId: string) => void;
  onClearance: () => void;
}) {
  const noun = scope === "IT" ? "IT" : "Non-IT";
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("ALL");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const scopedActive = useMemo(() => {
    return assignments.filter((row) => {
      if (row.returnedAt) return false;
      const asset = assets.find((item) => item.id === row.assetId);
      return (row.asset?.category ?? asset?.category) === scope;
    });
  }, [assignments, assets, scope]);

  const employeeRows = useMemo(() => {
    const byUser = new Map<string, EmployeeAssignmentRow>();

    for (const row of scopedActive) {
      if (!row.userId) continue;
      const existing = byUser.get(row.userId);
      if (existing) {
        existing.assignments.push(row);
        continue;
      }
      const staff = usersQuery.data?.find((user) => user.id === row.userId);
      byUser.set(row.userId, {
        userId: row.userId,
        fullName: row.user?.fullName ?? staff?.fullName ?? "Unknown staff",
        employeeId: row.user?.employeeId ?? staff?.employeeId ?? null,
        email: row.user?.email ?? staff?.email ?? null,
        departmentName:
          row.user?.department?.name ?? staff?.department?.name ?? null,
        assignments: [row],
      });
    }

    return Array.from(byUser.values()).sort((a, b) => {
      const byCount = b.assignments.length - a.assignments.length;
      if (byCount !== 0) return byCount;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [scopedActive, usersQuery.data]);

  const departmentHoldings = useMemo(
    () => scopedActive.filter((row) => row.departmentId && !row.userId),
    [scopedActive],
  );

  const filteredEmployees = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return employeeRows.filter((row) => {
      if (departmentId !== "ALL") {
        const staff = usersQuery.data?.find((user) => user.id === row.userId);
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
  }, [debouncedSearch, departmentId, employeeRows, usersQuery.data]);

  const selectedEmployee =
    employeeRows.find((row) => row.userId === selectedUserId) ?? null;

  useEffect(() => {
    if (selectedUserId && !employeeRows.some((row) => row.userId === selectedUserId)) {
      setSelectedUserId(null);
    }
  }, [employeeRows, selectedUserId]);

  const dataLoading = loading || usersQuery.isLoading;

  if (dataLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-2xl bg-muted" />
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employees…"
            className="h-9 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-xs outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
          disabled={departmentsQuery.isLoading}
          className="h-9 max-w-[200px] rounded-lg border border-input bg-card px-3 text-xs outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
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
          <button
            type="button"
            onClick={onHandover}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98] dark:border-border"
          >
            Handover PDF
          </button>
          <button
            type="button"
            onClick={onClearance}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-card px-3 text-xs font-medium hover:bg-muted hover:scale-[1.02] active:scale-[0.98] dark:border-border"
          >
            Clearance
          </button>
          <button
            type="button"
            onClick={onAssign}
            className="inline-flex h-9 items-center rounded-lg bg-steel px-3 text-xs font-medium text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
          >
            Assign asset
          </button>
        </div>
      </div>

      <p className="font-sans text-xs text-slate-500">
        {filteredEmployees.length} employee{filteredEmployees.length === 1 ? "" : "s"} with{" "}
        {noun} assets
      </p>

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
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90 md:block">
            <div className="overflow-x-auto">
              <table className="min-w-[720px] w-full text-left">
                <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs text-slate-500 dark:border-border dark:bg-muted/40 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Assets assigned</th>
                    <th className="w-12 px-2 py-3">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="font-sans text-sm text-slate-700 dark:text-slate-300">
                  {filteredEmployees.map((row) => (
                    <tr
                      key={row.userId}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedUserId(row.userId)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedUserId(row.userId);
                        }
                      }}
                      className={cn(
                        "cursor-pointer border-b border-slate-100 last:border-0 transition-colors hover:bg-muted/60 dark:border-border/60 dark:hover:bg-muted/40",
                        selectedUserId === row.userId && "bg-muted/50",
                      )}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {row.fullName}
                        </p>
                        {row.employeeId && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            ID {row.employeeId}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">{row.departmentName ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                          {row.assignments.length}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right">
                        <span className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500">
                          View
                          <ChevronRight className="size-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-3 md:hidden">
            {filteredEmployees.map((row) => (
              <motion.button
                key={row.userId}
                type="button"
                onClick={() => setSelectedUserId(row.userId)}
                whileTap={{ scale: 0.99 }}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md hover:bg-muted/50 dark:border-border dark:bg-card/90"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.fullName}
                    </p>
                    <p className="mt-1 font-sans text-xs text-slate-500">
                      {row.departmentName ?? "No department"}
                      {row.employeeId ? ` · ID ${row.employeeId}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex min-w-8 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                    {row.assignments.length}
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </>
      )}

      {departmentHoldings.length > 0 && (
        <section className="space-y-3 pt-2">
          <div>
            <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Department holdings
            </h3>
            <p className="mt-0.5 font-sans text-xs text-slate-500">
              {noun} assets assigned directly to a department (not an employee)
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {departmentHoldings.map((row) => {
              const asset = assets.find((item) => item.id === row.assetId);
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => onOpen(row.assetId)}
                  className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm backdrop-blur-md hover:bg-muted/50 dark:border-border dark:bg-card/90"
                >
                  <p className="font-mono text-xs text-slate-500">
                    {row.asset?.assetCode ?? asset?.assetCode}
                  </p>
                  <p className="mt-1 font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {row.asset?.name ?? asset?.name}
                  </p>
                  <p className="mt-1 font-sans text-xs text-slate-500">
                    {row.department?.name ?? "Department"} · Issued{" "}
                    {formatAssetDateTime(row.assignedAt)}
                  </p>
                  {row.isTemporary && (
                    <div className="mt-2">
                      <StatusPill status="Temporary" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <AnimatePresence>
        {selectedEmployee && (
          <EmployeeAssetsDrawer
            key={selectedEmployee.userId}
            employee={selectedEmployee}
            assets={assets}
            scope={scope}
            onClose={() => setSelectedUserId(null)}
            onOpenAsset={onOpen}
            onRecordReturn={() => {
              onReturnEmployee(selectedEmployee.userId);
              setSelectedUserId(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
