"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { SearchableReportFilter } from "@/components/erp/assets/SearchableReportFilter";
import { DatePicker } from "@/components/ui/date-picker";
import {
  useClassroomActivityLogs,
  useClassroomRooms,
} from "@/hooks/use-classroom";
import { useDepartments } from "@/hooks/use-departments";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  formatBookingDate,
  type ClassroomActivityLogFilters,
  type ClassroomBookingLogAction,
} from "@/lib/classroom";
import { fetchUsers } from "@/lib/users";
import { cn } from "@/lib/utils";

const filterSelect =
  "h-9 w-full min-w-[9rem] rounded-lg border border-slate-200/80 bg-white/90 px-3 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";

function formatLogWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ClassroomActivityLogPanel({
  actorUserId,
  actorRole,
}: {
  actorUserId: string;
  actorRole: DashboardView;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [action, setAction] = useState<ClassroomBookingLogAction | "">("");
  const [roomId, setRoomId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [userId, setUserId] = useState("");
  const [page, setPage] = useState(1);

  const filters: ClassroomActivityLogFilters = useMemo(
    () => ({
      from: from || undefined,
      to: to || undefined,
      action,
      roomId: roomId || undefined,
      departmentId: departmentId || undefined,
      userId: userId || undefined,
      page,
      pageSize: 25,
    }),
    [from, to, action, roomId, departmentId, userId, page],
  );

  const logs = useClassroomActivityLogs(
    actorUserId,
    actorRole,
    filters,
    true,
  );
  const rooms = useClassroomRooms(true);
  const departments = useDepartments();
  const users = useQuery({
    queryKey: ["classroom", "activity-log-users"],
    queryFn: () => fetchUsers(),
  });

  const userOptions = useMemo(
    () =>
      (users.data ?? [])
        .slice()
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map((u) => ({
          id: u.id,
          label: u.fullName,
          detail: u.email,
          searchText: `${u.fullName} ${u.email} ${u.employeeId ?? ""}`,
        })),
    [users.data],
  );

  const items = logs.data?.items ?? [];
  const total = logs.data?.total ?? 0;
  const totalPages = logs.data?.totalPages ?? 1;

  const resetPage = () => setPage(1);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Classroom activity log
        </h2>
        <p className="text-xs text-slate-500">
          History of classroom bookings created or cancelled. Newest first.
        </p>
      </div>

      <div className="grid gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-border dark:bg-card/90 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">From</label>
          <DatePicker
            value={from}
            onChange={(v) => {
              setFrom(v);
              resetPage();
            }}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">To</label>
          <DatePicker
            value={to}
            onChange={(v) => {
              setTo(v);
              resetPage();
            }}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">Action</label>
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value as ClassroomBookingLogAction | "");
              resetPage();
            }}
            className={filterSelect}
          >
            <option value="">All actions</option>
            <option value="CREATED">Created</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">Room</label>
          <select
            value={roomId}
            onChange={(e) => {
              setRoomId(e.target.value);
              resetPage();
            }}
            className={filterSelect}
          >
            <option value="">All rooms</option>
            {(rooms.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.building} · {r.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">
            Department
          </label>
          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              resetPage();
            }}
            className={filterSelect}
          >
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-500">
            Performed by
          </label>
          <SearchableReportFilter
            options={userOptions}
            value={userId || "ALL"}
            onChange={(id) => {
              setUserId(id === "ALL" ? "" : id);
              resetPage();
            }}
            allLabel="All users"
            placeholder="Search name or email…"
            emptyText="No users found."
            loading={users.isLoading}
            className="h-9 w-full min-w-[9rem] max-w-none border-slate-200/80 bg-white/90 dark:border-border dark:bg-card/90"
          />
        </div>
      </div>

      {logs.isLoading && (
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      )}
      {logs.isError && (
        <p className="text-sm text-rose-600">Could not load activity log.</p>
      )}

      {!logs.isLoading && !logs.isError && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-border dark:bg-card/90">
            <table className="min-w-[960px] w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-border dark:bg-muted/40">
                <tr>
                  <th className="px-3 py-2.5">Date & time</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Who</th>
                  <th className="px-3 py-2.5">Room</th>
                  <th className="px-3 py-2.5">Booking slot</th>
                  <th className="px-3 py-2.5">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-10 text-center text-sm text-slate-500"
                    >
                      No activity matches these filters.
                    </td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-slate-100 last:border-0 dark:border-border/60"
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs">
                        {formatLogWhen(row.createdAt)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-medium",
                            row.action === "CREATED"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
                          )}
                        >
                          {row.action === "CREATED" ? "Created" : "Cancelled"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {row.performedBy.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.performedBy.department?.name ??
                            row.departmentName ??
                            "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs">{row.roomName}</td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                        {formatBookingDate(row.bookingDate)}
                        <br />
                        {row.startTime}–{row.endTime}
                      </td>
                      <td className="px-3 py-2.5 text-xs max-w-[16rem]">
                        <span className="line-clamp-2">
                          {row.purpose?.trim() || "—"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {total} entr{total === 1 ? "y" : "ies"}
              {totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200/80 bg-card px-2.5 disabled:opacity-50 dark:border-border"
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200/80 bg-card px-2.5 disabled:opacity-50 dark:border-border"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
