"use client";

import { useMemo, useState } from "react";
import { WriteButton } from "@/components/erp/WriteButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateShift, useShifts, useUpdateShift } from "@/hooks/use-shifts";
import { ApiError } from "@/lib/api";
import {
  DAY_LABELS,
  SHIFT_STAFF_TYPE_LABELS,
  formatOffDays,
  formatShiftHours,
  type ShiftStaffType,
  type WorkingShift,
} from "@/lib/shifts";
import { cn } from "@/lib/utils";

type Draft = {
  id: string | null;
  name: string;
  startTime: string;
  endTime: string;
  offDays: number[];
  staffType: ShiftStaffType;
  isActive: boolean;
};

const EMPTY_DRAFT: Draft = {
  id: null,
  name: "",
  startTime: "08:00",
  endTime: "17:00",
  offDays: [6, 7],
  staffType: "NON_ACADEMIC",
  isActive: true,
};

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function WorkingShiftsSettings() {
  const shiftsQuery = useShifts();
  const createShift = useCreateShift();
  const updateShift = useUpdateShift();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shifts = shiftsQuery.data ?? [];
  const pending = createShift.isPending || updateShift.isPending;

  const openNew = () => {
    setError(null);
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (shift: WorkingShift) => {
    setError(null);
    setDraft({
      id: shift.id,
      name: shift.name,
      startTime: shift.startTime,
      endTime: shift.endTime,
      offDays: [...shift.offDays],
      staffType: shift.staffType,
      isActive: shift.isActive,
    });
  };

  const toggleOffDay = (day: number) => {
    if (!draft) return;
    setDraft({
      ...draft,
      offDays: draft.offDays.includes(day)
        ? draft.offDays.filter((value) => value !== day)
        : [...draft.offDays, day].sort((a, b) => a - b),
    });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) {
      setError("Name is required");
      return;
    }
    if (draft.startTime >= draft.endTime) {
      setError("End time must be after start time");
      return;
    }
    setError(null);
    try {
      if (draft.id) {
        await updateShift.mutateAsync({
          id: draft.id,
          payload: {
            actorRole: "HR",
            name,
            startTime: draft.startTime,
            endTime: draft.endTime,
            offDays: draft.offDays,
            staffType: draft.staffType,
            isActive: draft.isActive,
          },
        });
      } else {
        await createShift.mutateAsync({
          actorRole: "HR",
          name,
          startTime: draft.startTime,
          endTime: draft.endTime,
          offDays: draft.offDays,
          staffType: draft.staffType,
          isActive: draft.isActive,
        });
      }
      setDraft(null);
    } catch (caught) {
      const message =
        caught instanceof ApiError || caught instanceof Error
          ? caught.message
          : "Could not save the shift";
      setError(message);
    }
  };

  const disableShift = async (shift: WorkingShift) => {
    try {
      await updateShift.mutateAsync({
        id: shift.id,
        payload: { actorRole: "HR", isActive: false },
      });
    } catch {
      /* toast from mutation */
    }
  };

  const enableShift = async (shift: WorkingShift) => {
    try {
      await updateShift.mutateAsync({
        id: shift.id,
        payload: { actorRole: "HR", isActive: true },
      });
    } catch {
      /* toast from mutation */
    }
  };

  const sorted = useMemo(
    () =>
      [...shifts].sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [shifts],
  );

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Working Shifts
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            Define campus working hours and weekly off days. Staff create/edit requires a
            compatible shift (Academic / Non-Academic / Both). HR only.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          Add shift
        </button>
      </div>

      {shiftsQuery.isLoading && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">Loading shifts…</p>
      )}
      {shiftsQuery.isError && (
        <div className="flex flex-wrap items-center gap-3 font-sans text-sm text-rose-700 dark:text-rose-300">
          <span>Shifts could not be loaded.</span>
          <button
            type="button"
            onClick={() => {
              void shiftsQuery.refetch();
            }}
            className="cursor-pointer font-medium underline"
          >
            Retry
          </button>
        </div>
      )}
      {!shiftsQuery.isLoading && !shiftsQuery.isError && sorted.length === 0 && (
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
          No working shifts yet. Add Standard and Academic defaults, then assign them on staff
          profiles.
        </p>
      )}

      {sorted.length > 0 && (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-border">
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Name
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Hours
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Off days
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Audience
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Staff
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Status
                </th>
                <th className="pb-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((shift) => (
                <tr
                  key={shift.id}
                  className="border-b border-slate-100 last:border-0 dark:border-border/60"
                >
                  <td className="py-3 font-sans text-sm font-medium text-slate-800 dark:text-slate-100">
                    {shift.name}
                  </td>
                  <td className="py-3 font-sans text-sm text-slate-600 dark:text-slate-300">
                    {formatShiftHours(shift.startTime, shift.endTime)}
                  </td>
                  <td className="py-3 font-sans text-sm text-slate-600 dark:text-slate-300">
                    {formatOffDays(shift.offDays)}
                  </td>
                  <td className="py-3 font-sans text-sm text-slate-600 dark:text-slate-300">
                    {SHIFT_STAFF_TYPE_LABELS[shift.staffType]}
                  </td>
                  <td className="py-3 font-sans text-sm text-slate-600 dark:text-slate-300">
                    {shift._count?.users ?? 0}
                  </td>
                  <td className="py-3">
                    <span
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        shift.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-border dark:bg-muted dark:text-slate-300",
                      )}
                    >
                      {shift.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(shift)}
                        className="cursor-pointer font-sans text-xs font-medium text-steel hover:underline dark:text-primary"
                      >
                        Edit
                      </button>
                      {shift.isActive ? (
                        <button
                          type="button"
                          onClick={() => void disableShift(shift)}
                          disabled={pending}
                          className="cursor-pointer font-sans text-xs font-medium text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-400"
                        >
                          Disable
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void enableShift(shift)}
                          disabled={pending}
                          className="cursor-pointer font-sans text-xs font-medium text-emerald-700 hover:underline disabled:opacity-50 dark:text-emerald-400"
                        >
                          Enable
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto custom-scrollbar sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit working shift" : "Add working shift"}</DialogTitle>
            <DialogDescription>
              Hours use 24-hour HH:mm. Off days follow Mon–Sun (Academic defaults Tue/Wed;
              Non-Academic Sat/Sun).
            </DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="shift-name">Name</Label>
                <Input
                  id="shift-name"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="Standard 8-5"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="shift-start">Start</Label>
                  <Input
                    id="shift-start"
                    type="time"
                    value={draft.startTime}
                    onChange={(event) =>
                      setDraft({ ...draft, startTime: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="shift-end">End</Label>
                  <Input
                    id="shift-end"
                    type="time"
                    value={draft.endTime}
                    onChange={(event) => setDraft({ ...draft, endTime: event.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Audience</Label>
                <Select
                  value={draft.staffType}
                  onValueChange={(value) =>
                    setDraft({ ...draft, staffType: value as ShiftStaffType })
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SHIFT_STAFF_TYPE_LABELS) as ShiftStaffType[]).map(
                      (option) => (
                        <SelectItem key={option} value={option}>
                          {SHIFT_STAFF_TYPE_LABELS[option]}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Weekly off days</Label>
                <div className="flex flex-wrap gap-2">
                  {ALL_DAYS.map((day) => {
                    const active = draft.offDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleOffDay(day)}
                        className={cn(
                          "h-9 min-w-11 rounded-lg border px-2 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "border-navy bg-navy text-white dark:border-gold dark:bg-gold dark:text-navy"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-muted dark:border-border dark:bg-card dark:text-slate-300",
                        )}
                      >
                        {DAY_LABELS[day]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 font-sans text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(event) =>
                    setDraft({ ...draft, isActive: event.target.checked })
                  }
                  className="size-4 rounded border-slate-300"
                />
                Active (assignable on staff forms)
              </label>

              {error && (
                <p className="font-sans text-sm text-rose-600 dark:text-rose-400">{error}</p>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="h-9 cursor-pointer rounded-lg border px-4 text-sm font-medium hover:bg-muted"
            >
              Cancel
            </button>
            <WriteButton
              type="button"
              pending={pending}
              onClick={() => void save()}
              className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {pending ? "Saving…" : draft?.id ? "Save changes" : "Create shift"}
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
