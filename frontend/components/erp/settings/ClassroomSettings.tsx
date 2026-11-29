"use client";

import { useState } from "react";
import { toast } from "sonner";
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
import { useClassrooms, useSaveClassroom } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import { classroomSeatLabel, type ClassroomSummary } from "@/lib/bookings";
import type { DashboardView } from "@/lib/dashboard-view";

type Draft = {
  id: string | null;
  name: string;
  location: string;
  seats: string;
  maxSeats: string;
  isActive: boolean;
};

const EMPTY_DRAFT: Draft = {
  id: null,
  name: "",
  location: "",
  seats: "",
  maxSeats: "",
  isActive: true,
};

function wholeNumber(raw: string) {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 ? value : null;
}

export function ClassroomSettings({ actorView }: { actorView: DashboardView }) {
  const classroomsQuery = useClassrooms();
  const saveClassroom = useSaveClassroom();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setError(null);
    setDraft(EMPTY_DRAFT);
  };

  const openEdit = (room: ClassroomSummary) => {
    setError(null);
    setDraft({
      id: room.id,
      name: room.name,
      location: room.location,
      seats: String(room.seats),
      maxSeats: String(room.maxSeats),
      isActive: room.isActive,
    });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    const location = draft.location.trim();
    const seats = wholeNumber(draft.seats);
    const maxSeats = wholeNumber(draft.maxSeats);
    if (!name || !location) {
      setError("Name and location are required");
      return;
    }
    if (seats === null || maxSeats === null) {
      setError("Fixed seats and maximum seats are required");
      return;
    }
    if (maxSeats < seats) {
      setError("Maximum seats must be at least the fixed seats");
      return;
    }
    setError(null);
    try {
      await saveClassroom.mutateAsync({
        id: draft.id,
        payload: {
          actorRole: actorView,
          name,
          location,
          seats,
          maxSeats,
          isActive: draft.isActive,
        },
      });
      toast.success(draft.id ? "Classroom updated" : "Classroom added");
      setDraft(null);
    } catch (caught) {
      const message =
        caught instanceof ApiError || caught instanceof Error ? caught.message : "Could not save the classroom";
      setError(message);
      toast.error(message);
    }
  };

  const rooms = classroomsQuery.data ?? [];

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/75">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Classrooms
          </h2>
          <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
            Fixed seats are already in the room. Maximum seats includes extra seats that can be brought in.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          Add classroom
        </button>
      </div>

      {classroomsQuery.isLoading && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading classrooms…</p>
      )}
      {classroomsQuery.isError && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
          <span>Classrooms could not be loaded.</span>
          <button
            type="button"
            onClick={() => {
              void classroomsQuery.refetch();
            }}
            className="cursor-pointer font-medium underline"
          >
            Retry
          </button>
        </div>
      )}
      {!classroomsQuery.isLoading && !classroomsQuery.isError && rooms.length === 0 && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No classrooms yet.</p>
      )}
      {!classroomsQuery.isLoading && !classroomsQuery.isError && rooms.length > 0 && (
        <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          {rooms.map((room) => (
            <li
              key={room.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950/40"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{room.name}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {room.location} · {classroomSeatLabel(room.seats, room.maxSeats)}
                  {room.isActive ? "" : " · Inactive"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openEdit(room)}
                className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:text-slate-200"
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && !saveClassroom.isPending && setDraft(null)}>
        <DialogContent className="max-h-[min(36rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {draft?.id ? "Edit classroom" : "Add classroom"}
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              Fixed seats and maximum seats are both required. Maximum seats cannot be lower than the fixed seats.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-3">
              <div>
                <Label htmlFor="classroom-name">Name</Label>
                <Input
                  id="classroom-name"
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="classroom-location">Location</Label>
                <Input
                  id="classroom-location"
                  value={draft.location}
                  maxLength={120}
                  onChange={(event) => setDraft({ ...draft, location: event.target.value })}
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="classroom-seats">Fixed seats</Label>
                  <Input
                    id="classroom-seats"
                    type="number"
                    min={1}
                    required
                    value={draft.seats}
                    onChange={(event) => setDraft({ ...draft, seats: event.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="classroom-max-seats">Maximum seats</Label>
                  <Input
                    id="classroom-max-seats"
                    type="number"
                    min={1}
                    required
                    value={draft.maxSeats}
                    onChange={(event) => setDraft({ ...draft, maxSeats: event.target.value })}
                    className="mt-1"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
                  className="size-3.5 accent-[#071b3c]"
                />
                Available for booking
              </label>
              {error && <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
            </div>
          )}
          <DialogFooter className="gap-2 sm:justify-end">
            <button
              type="button"
              disabled={saveClassroom.isPending}
              onClick={() => setDraft(null)}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Cancel
            </button>
            <WriteButton
              type="button"
              pending={saveClassroom.isPending}
              onClick={() => save()}
              className="btn-primary h-9 cursor-pointer rounded-lg px-4 text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saveClassroom.isPending ? "Saving…" : "Save"}
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
