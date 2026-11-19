"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  useCreateRoom,
  useClassroomRooms,
  useDeleteRoom,
  useUpdateRoom,
} from "@/hooks/use-classroom";
import type { DashboardView } from "@/lib/dashboard-view";
import {
  FACILITY_LABELS,
  FACILITY_OPTIONS,
  formatRoomLabel,
  type ClassroomFacility,
  type ClassroomRoom,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

const field =
  "h-10 w-full rounded-lg border border-slate-200/80 bg-white/90 px-3 text-sm outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90";

export function RoomsManager({
  actorUserId,
  actorRole,
}: {
  actorUserId: string;
  actorRole: DashboardView;
}) {
  const roomsQuery = useClassroomRooms(true);
  const create = useCreateRoom();
  const update = useUpdateRoom();
  const remove = useDeleteRoom();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClassroomRoom | null>(null);
  const [building, setBuilding] = useState("");
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState(30);
  const [facilities, setFacilities] = useState<ClassroomFacility[]>([]);
  const [isActive, setIsActive] = useState(true);

  const rooms = useMemo(() => roomsQuery.data ?? [], [roomsQuery.data]);

  const roomsByBuilding = useMemo(() => {
    const map = new Map<string, ClassroomRoom[]>();
    for (const room of rooms) {
      const key = room.building.trim() || "Unassigned";
      const list = map.get(key) ?? [];
      list.push(room);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [rooms]);

  const openCreate = () => {
    setEditing(null);
    setBuilding("");
    setName("");
    setCapacity(30);
    setFacilities([]);
    setIsActive(true);
    setShowForm(true);
  };

  const openEdit = (room: ClassroomRoom) => {
    setEditing(room);
    setBuilding(room.building);
    setName(room.name);
    setCapacity(room.capacity);
    setFacilities(
      room.facilities.filter((f): f is ClassroomFacility =>
        FACILITY_OPTIONS.includes(f as ClassroomFacility),
      ),
    );
    setIsActive(room.isActive);
    setShowForm(true);
  };

  const toggleFacility = (f: ClassroomFacility) => {
    setFacilities((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f],
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await update.mutateAsync({
          id: editing.id,
          payload: {
            building: building.trim(),
            name: name.trim(),
            capacity,
            facilities,
            isActive,
            actorUserId,
            actorRole,
          },
        });
      } else {
        await create.mutateAsync({
          building: building.trim(),
          name: name.trim(),
          capacity,
          facilities,
          actorUserId,
          actorRole,
        });
      }
      setShowForm(false);
    } catch {
      // Toast from mutation onError. Keep form open.
    }
  };

  const onDelete = async (room: ClassroomRoom) => {
    if (
      !window.confirm(
        `Remove ${formatRoomLabel(room)}? Rooms with history are deactivated instead.`,
      )
    ) {
      return;
    }
    try {
      await remove.mutateAsync({ id: room.id, actorUserId, actorRole });
    } catch {
      // Toast from mutation onError.
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-sans text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Rooms master
          </h2>
          <p className="text-xs text-slate-500">
            Admin & Logistics and DI can add, edit, or remove rooms.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium"
        >
          <Plus className="size-4" />
          Add room
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-border dark:bg-card/90"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Building</label>
              <input
                required
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                className={field}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Room name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={field}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Capacity</label>
              <input
                type="number"
                min={1}
                required
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className={field}
              />
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-500">Facilities available</p>
            <div className="flex flex-wrap gap-2">
              {FACILITY_OPTIONS.filter((f) => f !== "OTHER").map((f) => {
                const on = facilities.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleFacility(f)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium",
                      on
                        ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                        : "border-slate-200 dark:border-border",
                    )}
                  >
                    {FACILITY_LABELS[f]}
                  </button>
                );
              })}
            </div>
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Active
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-outline h-9 rounded-lg px-3 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={create.isPending || update.isPending}
              className="btn-primary h-9 rounded-lg px-3 text-sm"
            >
              {editing ? "Save changes" : "Create room"}
            </button>
          </div>
        </form>
      )}

      {roomsQuery.isLoading && (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      )}
      {roomsQuery.isError && (
        <p className="text-sm text-rose-600">Could not load rooms.</p>
      )}
      {!roomsQuery.isLoading && rooms.length === 0 && (
        <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500">
          No rooms yet. Add the first classroom.
        </p>
      )}

      <div className="space-y-6">
        {roomsByBuilding.map(([buildingName, buildingRooms]) => (
          <section key={buildingName} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200/70 pb-2 dark:border-border">
              <h3 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {buildingName}
              </h3>
              <span className="text-[11px] text-slate-500">
                {buildingRooms.length} room
                {buildingRooms.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {buildingRooms.map((room) => (
                <article
                  key={room.id}
                  className={cn(
                    "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90",
                    !room.isActive && "opacity-60",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-sans font-bold text-slate-900 dark:text-slate-100">
                        {room.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Capacity {room.capacity}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                        room.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-border dark:bg-muted",
                      )}
                    >
                      {room.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {room.facilities.map((f) => (
                      <span
                        key={f}
                        className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-muted dark:text-slate-300"
                      >
                        {FACILITY_LABELS[f as ClassroomFacility] ?? f}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(room)}
                      className="btn-outline flex h-8 flex-1 items-center justify-center gap-1 rounded-lg text-xs"
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(room)}
                      className="flex h-8 items-center justify-center gap-1 rounded-lg border border-rose-200 px-3 text-xs text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="size-3.5" />
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
