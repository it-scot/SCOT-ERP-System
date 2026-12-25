"use client";

import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/erp/AppShell";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { SriLankaHolidaySyncSettings } from "@/components/erp/settings/SriLankaHolidaySyncSettings";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useCreateManagedHolidaysBulk,
  useDeleteManagedHoliday,
  useManagedHolidays,
  useUpdateManagedHoliday,
} from "@/hooks/use-managed-holidays";
import { ApiError } from "@/lib/api";
import { canManageCampusHolidays } from "@/lib/dashboard-view";
import {
  HOLIDAY_AUDIENCE_LABELS,
  HOLIDAY_AUDIENCES,
  MANAGED_HOLIDAY_FORM_TYPES,
  MANAGED_HOLIDAY_TYPE_LABELS,
  type HolidayAudience,
  type ManagedHoliday,
  type ManagedHolidayItemInput,
  type ManagedHolidayType,
} from "@/lib/managed-holidays";
import { cn } from "@/lib/utils";

type DraftRow = {
  key: string;
  date: string;
  name: string;
  type: ManagedHolidayType;
  audience: HolidayAudience;
  disableBooking: "yes" | "no";
  note: string;
};

const EMPTY_ROW = (): DraftRow => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  date: "",
  name: "",
  type: "COMPANY_DECLARED",
  audience: "ALL_STAFF",
  disableBooking: "no",
  note: "",
});

function formatDay(date: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Colombo",
    }).format(new Date(`${date}T12:00:00+05:30`));
  } catch {
    return date;
  }
}

export function HolidaysWorkspace() {
  const router = useRouter();
  const { view } = useDashboardView();
  const { user, query } = useDashboardActor();
  const holidaysQuery = useManagedHolidays({ enabled: canManageCampusHolidays(view) });
  const createBulk = useCreateManagedHolidaysBulk();
  const updateHoliday = useUpdateManagedHoliday();
  const deleteHoliday = useDeleteManagedHoliday();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedHoliday | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([EMPTY_ROW()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedHoliday | null>(null);

  useEffect(() => {
    if (!query.isLoading && !canManageCampusHolidays(view)) {
      router.replace("/");
    }
  }, [query.isLoading, router, view]);

  const holidays = holidaysQuery.data ?? [];
  const actorUserId = user?.id ?? "";
  const actorRole: "HR" | "DI" = view === "DI" ? "DI" : "HR";
  const pending =
    createBulk.isPending || updateHoliday.isPending || deleteHoliday.isPending;

  const openCreate = () => {
    setEditing(null);
    setRows([EMPTY_ROW()]);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (holiday: ManagedHoliday) => {
    setEditing(holiday);
    setRows([
      {
        key: holiday.id,
        date: holiday.date,
        name: holiday.name,
        type: holiday.type,
        audience: holiday.audience ?? "ALL_STAFF",
        disableBooking: holiday.disableBooking ? "yes" : "no",
        note: holiday.note ?? "",
      },
    ]);
    setFormError(null);
    setFormOpen(true);
  };

  const updateRow = (key: string, patch: Partial<DraftRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const parsedRows = (): ManagedHolidayItemInput[] | null => {
    const items: ManagedHolidayItemInput[] = [];
    for (const row of rows) {
      const name = row.name.trim();
      if (!row.date || !name) {
        setFormError("Each holiday needs a date and name");
        return null;
      }
      items.push({
        date: row.date,
        name,
        type: row.type,
        audience: row.audience,
        disableBooking: row.disableBooking === "yes",
        note: row.note.trim() || undefined,
      });
    }
    return items;
  };

  const save = async () => {
    if (!actorUserId) {
      setFormError(`${actorRole} user is not ready yet`);
      return;
    }
    const items = parsedRows();
    if (!items) return;
    setFormError(null);
    try {
      if (editing) {
        const item = items[0]!;
        await updateHoliday.mutateAsync({
          id: editing.id,
          payload: {
            actorRole,
            actorUserId,
            date: item.date,
            name: item.name,
            type: item.type,
            audience: item.audience ?? "ALL_STAFF",
            disableBooking: item.disableBooking,
            note: item.note ?? null,
          },
        });
      } else {
        await createBulk.mutateAsync({
          actorRole,
          actorUserId,
          holidays: items,
        });
      }
      setFormOpen(false);
      setEditing(null);
    } catch (error) {
      if (error instanceof ApiError || error instanceof Error) {
        setFormError(error.message);
        return;
      }
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !actorUserId) return;
    try {
      await deleteHoliday.mutateAsync({
        id: deleteTarget.id,
        actorRole,
        actorUserId,
      });
      setDeleteTarget(null);
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof Error)) return;
    }
  };

  const yearGroups = useMemo(() => {
    const map = new Map<string, ManagedHoliday[]>();
    for (const holiday of holidays) {
      const year = holiday.date.slice(0, 4);
      const list = map.get(year) ?? [];
      list.push(holiday);
      map.set(year, list);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [holidays]);

  if (!canManageCampusHolidays(view)) {
    return <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow={view === "DI" ? "Digital Infrastructure" : "Human Resources"}
        title="Holiday Management"
      >
        <WriteButton
          pending={pending}
          onClick={openCreate}
          className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Plus className="size-4" />
          Add holidays
        </WriteButton>
      </PageHeader>
      <p className="-mt-3 font-sans text-sm text-slate-500 dark:text-slate-400">
        Manage campus holidays, booking blocks, and Sri Lanka public holiday sync for Bookings and Attendance.
      </p>

      <SriLankaHolidaySyncSettings actorView={actorRole} showManageLink={false} />

      {holidaysQuery.isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      ) : holidaysQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-8 text-center dark:border-rose-900 dark:bg-rose-950/30">
          <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
            Could not load holidays.
          </p>
          <button
            type="button"
            onClick={() => void holidaysQuery.refetch()}
            className="mt-3 h-9 cursor-pointer rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          >
            Try again
          </button>
        </div>
      ) : holidays.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 py-14 text-center dark:border-slate-600">
          <CalendarDays className="size-8 text-slate-400 dark:text-slate-500" />
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No campus holidays yet
          </p>
          <p className="max-w-sm font-sans text-xs text-slate-500 dark:text-slate-400">
            Add company-declared days, events, or extra statutory holidays. Public Sri Lanka
            holidays already appear on Bookings Month view.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {yearGroups.map(([year, rowsForYear]) => (
            <section key={year} className="space-y-3">
              <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {year}
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/75">
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rowsForYear.map((holiday) => {
                    return (
                      <li
                        key={holiday.id}
                        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {holiday.name}
                            </p>
                            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[10px] font-medium text-violet-800 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-200">
                              {MANAGED_HOLIDAY_TYPE_LABELS[holiday.type]}
                            </span>
                            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-medium text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
                              {HOLIDAY_AUDIENCE_LABELS[holiday.audience ?? "ALL_STAFF"]}
                            </span>
                            {holiday.disableBooking ? (
                              <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                                Booking closed
                              </span>
                            ) : (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                                Booking open
                              </span>
                            )}
                          </div>
                          <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                            {formatDay(holiday.date)}
                            {holiday.note ? ` · ${holiday.note}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={pending}
                            title="Edit"
                            onClick={() => openEdit(holiday)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            title="Delete"
                            onClick={() => setDeleteTarget(holiday)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          ))}
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !open && setFormOpen(false)}>
        <DialogContent className="max-h-[90dvh] gap-0 overflow-hidden p-0 sm:max-w-2xl dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200/80 px-4 py-4 pr-12 sm:px-6 dark:border-slate-700">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {editing ? "Edit holiday" : "Add holidays"}
              </DialogTitle>
              <DialogDescription className="font-sans text-sm text-slate-500 dark:text-slate-400">
                {editing
                  ? "Update this holiday. Changes apply to Bookings Month view."
                  : "Add one or more holidays. Toggle Disable booking to close that day for new reservations."}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="custom-scrollbar max-h-[min(28rem,55dvh)] space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {rows.map((row, index) => (
              <div
                key={row.key}
                className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-950/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-sans text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    Holiday {index + 1}
                  </p>
                  {!editing && rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                      className="cursor-pointer font-sans text-xs font-medium text-rose-600 dark:text-rose-300"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`date-${row.key}`}>Date</Label>
                    <Input
                      id={`date-${row.key}`}
                      type="date"
                      value={row.date}
                      onChange={(event) => updateRow(row.key, { date: event.target.value })}
                      className="dark:border-slate-600 dark:bg-slate-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`name-${row.key}`}>Name</Label>
                    <Input
                      id={`name-${row.key}`}
                      value={row.name}
                      onChange={(event) => updateRow(row.key, { name: event.target.value })}
                      placeholder="e.g. Founder’s Day"
                      className="dark:border-slate-600 dark:bg-slate-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Type</Label>
                    <Select
                      value={row.type}
                      onValueChange={(value) =>
                        updateRow(row.key, { type: value as ManagedHolidayType })
                      }
                    >
                      <SelectTrigger className="dark:border-slate-600 dark:bg-slate-950">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(row.type === "STATUTORY"
                          ? (["STATUTORY", ...MANAGED_HOLIDAY_FORM_TYPES] as ManagedHolidayType[])
                          : MANAGED_HOLIDAY_FORM_TYPES
                        ).map((type) => (
                          <SelectItem key={type} value={type}>
                            {MANAGED_HOLIDAY_TYPE_LABELS[type]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Audience</Label>
                    <Select
                      value={row.audience}
                      onValueChange={(value) =>
                        updateRow(row.key, { audience: value as HolidayAudience })
                      }
                    >
                      <SelectTrigger className="dark:border-slate-600 dark:bg-slate-950">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HOLIDAY_AUDIENCES.map((audience) => (
                          <SelectItem key={audience} value={audience}>
                            {HOLIDAY_AUDIENCE_LABELS[audience]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Disable booking</Label>
                    <Select
                      value={row.disableBooking}
                      onValueChange={(value) =>
                        updateRow(row.key, { disableBooking: value as "yes" | "no" })
                      }
                    >
                      <SelectTrigger className="dark:border-slate-600 dark:bg-slate-950">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">Yes</SelectItem>
                        <SelectItem value="no">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor={`note-${row.key}`}>Note (optional)</Label>
                    <Input
                      id={`note-${row.key}`}
                      value={row.note}
                      onChange={(event) => updateRow(row.key, { note: event.target.value })}
                      placeholder="Shown to HR & DI only in this list"
                      className="dark:border-slate-600 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>
            ))}

            {!editing && (
              <button
                type="button"
                onClick={() => setRows((current) => [...current, EMPTY_ROW()])}
                className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <Plus className="size-3.5" />
                Add another holiday
              </button>
            )}

            {formError && (
              <p className="font-sans text-sm text-rose-700 dark:text-rose-300">{formError}</p>
            )}
          </div>

          <DialogFooter className="shrink-0">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 font-sans text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Cancel
            </button>
            <WriteButton
              pending={pending}
              onClick={() => void save()}
              className="btn-primary h-11 w-full cursor-pointer rounded-xl px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg"
            >
              {editing ? "Save changes" : "Save holidays"}
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="dark:border-slate-700 dark:bg-slate-900">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete holiday?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Remove “${deleteTarget.name}” on ${formatDay(deleteTarget.date)} from the campus calendar.`
                : "Remove this holiday."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              className={cn(
                "cursor-pointer bg-rose-700 text-white hover:bg-rose-800",
                pending && "opacity-50",
              )}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
