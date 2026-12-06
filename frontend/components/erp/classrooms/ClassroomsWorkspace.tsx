"use client";

import { Building2, Pencil, Plus, Power } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { WriteButton } from "@/components/erp/WriteButton";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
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
import { useClassrooms, useFacilities, useSaveClassroom } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  classroomSeatLabel,
  type ClassroomSummary,
  type FacilitySummary,
} from "@/lib/bookings";
import { canManageClassrooms } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

type Draft = {
  id: string | null;
  name: string;
  location: string;
  seats: string;
  maxSeats: string;
  isActive: boolean;
  facilityIds: string[];
};

const EMPTY_DRAFT: Draft = {
  id: null,
  name: "",
  location: "",
  seats: "",
  maxSeats: "",
  isActive: true,
  facilityIds: [],
};

const CREATE_BUILDING_VALUE = "__create_building__";

function wholeNumber(raw: string) {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 ? value : null;
}

/** Prefer room-friendly built-ins; Generator stays bookable separately. */
function assignableFacilities(facilities: FacilitySummary[]) {
  return facilities
    .filter((facility) => facility.isActive && facility.name !== "Generator")
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function ClassroomsWorkspace() {
  const router = useRouter();
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const classroomsQuery = useClassrooms();
  const facilitiesQuery = useFacilities();
  const saveClassroom = useSaveClassroom();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  /** Buildings created in this session before any classroom uses them. */
  const [extraBuildings, setExtraBuildings] = useState<string[]>([]);
  const [creatingBuilding, setCreatingBuilding] = useState(false);
  const [newBuildingName, setNewBuildingName] = useState("");
  const [buildingError, setBuildingError] = useState<string | null>(null);

  useEffect(() => {
    if (actor.query.isLoading) return;
    if (!canManageClassrooms(view)) router.replace("/");
  }, [actor.query.isLoading, router, view]);

  const facilities = useMemo(
    () => assignableFacilities(facilitiesQuery.data ?? []),
    [facilitiesQuery.data],
  );
  const rooms = useMemo(() => {
    const list = [...(classroomsQuery.data ?? [])].sort((a, b) => {
      const building = a.location.localeCompare(b.location);
      if (building !== 0) return building;
      return a.name.localeCompare(b.name);
    });
    if (statusFilter === "active") return list.filter((room) => room.isActive);
    if (statusFilter === "inactive") return list.filter((room) => !room.isActive);
    return list;
  }, [classroomsQuery.data, statusFilter]);

  const buildings = useMemo(() => {
    const names = new Set<string>();
    for (const room of classroomsQuery.data ?? []) {
      const name = room.location.trim();
      if (name) names.add(name);
    }
    for (const name of extraBuildings) names.add(name);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [classroomsQuery.data, extraBuildings]);

  const resetBuildingCreate = () => {
    setCreatingBuilding(false);
    setNewBuildingName("");
    setBuildingError(null);
  };

  const openNew = () => {
    setError(null);
    resetBuildingCreate();
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (room: ClassroomSummary) => {
    setError(null);
    resetBuildingCreate();
    setDraft({
      id: room.id,
      name: room.name,
      location: room.location,
      seats: String(room.seats),
      maxSeats: String(room.maxSeats),
      isActive: room.isActive,
      facilityIds: room.builtInFacilities.map((facility) => facility.id),
    });
  };

  const addBuilding = () => {
    const name = newBuildingName.trim();
    if (!name) {
      setBuildingError("Building name is required");
      return;
    }
    if (name.length > 120) {
      setBuildingError("Building name is too long");
      return;
    }
    const exists = buildings.some((building) => building.toLowerCase() === name.toLowerCase());
    if (exists) {
      setBuildingError("That building already exists");
      return;
    }
    setExtraBuildings((current) => [...current, name].sort((a, b) => a.localeCompare(b)));
    setDraft((current) => (current ? { ...current, location: name } : current));
    resetBuildingCreate();
    toast.success("Building added");
  };

  const toggleFacility = (id: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      facilityIds: draft.facilityIds.includes(id)
        ? draft.facilityIds.filter((value) => value !== id)
        : [...draft.facilityIds, id],
    });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    const location = draft.location.trim();
    const seats = wholeNumber(draft.seats);
    const maxSeats = wholeNumber(draft.maxSeats);
    if (!name || !location) {
      setError("Name and building are required");
      return;
    }
    if (seats === null || maxSeats === null) {
      setError("Capacity needs fixed seats and maximum seats");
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
          actorRole: view,
          name,
          location,
          seats,
          maxSeats,
          isActive: draft.isActive,
          builtInFacilityIds: draft.facilityIds,
        },
      });
      toast.success(draft.id ? "Classroom updated" : "Classroom added");
      setDraft(null);
    } catch (caught) {
      const message =
        caught instanceof ApiError || caught instanceof Error
          ? caught.message
          : "Could not save the classroom";
      setError(message);
      toast.error(message);
    }
  };

  const setActive = async (room: ClassroomSummary, isActive: boolean) => {
    try {
      await saveClassroom.mutateAsync({
        id: room.id,
        payload: {
          actorRole: view,
          name: room.name,
          location: room.location,
          seats: room.seats,
          maxSeats: room.maxSeats,
          isActive,
          builtInFacilityIds: room.builtInFacilities.map((facility) => facility.id),
        },
      });
      toast.success(isActive ? "Classroom enabled" : "Classroom disabled");
    } catch (caught) {
      toast.error(
        caught instanceof ApiError || caught instanceof Error
          ? caught.message
          : "Could not update status",
      );
    }
  };

  if (!canManageClassrooms(view)) {
    return <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="Classrooms">
        <WriteButton
          pending={saveClassroom.isPending}
          onClick={openNew}
          className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Plus className="size-4" />
          Add classroom
        </WriteButton>
      </PageHeader>
      <p className="-mt-3 font-sans text-sm text-slate-500 dark:text-slate-400">
        Manage rooms for Bookings. Inactive classrooms stay off the booking calendar. Built-in
        facilities show as badges when staff book.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Label className="sr-only">Status filter</Label>
        <Select
          value={statusFilter}
          onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
        >
          <SelectTrigger className="h-9 w-40 dark:border-slate-600 dark:bg-slate-950">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {classroomsQuery.isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      ) : classroomsQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-8 text-center dark:border-rose-900 dark:bg-rose-950/30">
          <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
            Could not load classrooms.
          </p>
          <button
            type="button"
            onClick={() => void classroomsQuery.refetch()}
            className="mt-3 h-9 cursor-pointer rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          >
            Try again
          </button>
        </div>
      ) : rooms.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 py-14 text-center dark:border-slate-600">
          <Building2 className="size-8 text-slate-400 dark:text-slate-500" />
          <p className="font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
            No classrooms match
          </p>
          <p className="max-w-sm font-sans text-xs text-slate-500 dark:text-slate-400">
            Add a classroom or clear the status filter.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rooms.map((room) => (
            <li
              key={room.id}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/75"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {room.name}
                    </h2>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[10px] font-medium",
                        room.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                      )}
                    >
                      {room.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                    {room.location} · {classroomSeatLabel(room.seats, room.maxSeats)}
                  </p>
                  {room.builtInFacilities.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {room.builtInFacilities.map((facility) => (
                        <span
                          key={facility.id}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                            facility.name === "Projector"
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                          )}
                        >
                          {facility.name === "Projector" ? "🖥️ " : ""}
                          {facility.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="font-sans text-[11px] text-slate-400 dark:text-slate-500">
                      No built-in facilities
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saveClassroom.isPending}
                    onClick={() => openEdit(room)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={saveClassroom.isPending}
                    onClick={() => void setActive(room, !room.isActive)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50",
                      room.isActive
                        ? "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
                    )}
                  >
                    <Power className="size-3.5" />
                    {room.isActive ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={draft !== null}
        onOpenChange={(open) => {
          if (open || saveClassroom.isPending) return;
          setDraft(null);
          resetBuildingCreate();
        }}
      >
        <DialogContent className="max-h-[min(40rem,calc(100dvh-2rem))] gap-0 overflow-hidden p-0 sm:max-w-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200/80 px-4 py-4 pr-12 sm:px-6 dark:border-slate-700">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {draft?.id ? "Edit classroom" : "Add classroom"}
              </DialogTitle>
              <DialogDescription className="text-slate-500 dark:text-slate-400">
                Building is shown as the group on Bookings. Capacity is fixed seats through maximum
                with extras.
              </DialogDescription>
            </DialogHeader>
          </div>

          {draft && (
            <div className="custom-scrollbar max-h-[min(28rem,55dvh)] space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
              <div>
                <Label htmlFor="classroom-name">Name</Label>
                <Input
                  id="classroom-name"
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="mt-1 dark:border-slate-600 dark:bg-slate-950"
                  placeholder="e.g. Classroom 101"
                />
              </div>
              <div>
                <Label htmlFor="classroom-building">Building</Label>
                <Select
                  value={
                    creatingBuilding
                      ? CREATE_BUILDING_VALUE
                      : draft.location || undefined
                  }
                  onValueChange={(value) => {
                    if (value === CREATE_BUILDING_VALUE) {
                      setCreatingBuilding(true);
                      setNewBuildingName("");
                      setBuildingError(null);
                      return;
                    }
                    resetBuildingCreate();
                    setDraft({ ...draft, location: value });
                  }}
                >
                  <SelectTrigger
                    id="classroom-building"
                    className="mt-1 dark:border-slate-600 dark:bg-slate-950"
                  >
                    <SelectValue placeholder="Select a building" />
                  </SelectTrigger>
                  <SelectContent>
                    {buildings.map((building) => (
                      <SelectItem key={building} value={building}>
                        {building}
                      </SelectItem>
                    ))}
                    <SelectItem value={CREATE_BUILDING_VALUE}>
                      + Create new building…
                    </SelectItem>
                  </SelectContent>
                </Select>
                {creatingBuilding && (
                  <div className="mt-2 space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-950/50">
                    <Label htmlFor="new-building-name">New building name</Label>
                    <Input
                      id="new-building-name"
                      value={newBuildingName}
                      maxLength={120}
                      autoFocus
                      onChange={(event) => {
                        setNewBuildingName(event.target.value);
                        if (buildingError) setBuildingError(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addBuilding();
                        }
                      }}
                      className="dark:border-slate-600 dark:bg-slate-950"
                      placeholder="e.g. Building 03"
                    />
                    {buildingError && (
                      <p className="text-xs text-rose-700 dark:text-rose-300">{buildingError}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={addBuilding}
                        className="btn-primary h-8 cursor-pointer rounded-lg px-3 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
                      >
                        Add building
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetBuildingCreate();
                        }}
                        className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="classroom-seats">Fixed seats</Label>
                  <Input
                    id="classroom-seats"
                    type="number"
                    min={1}
                    value={draft.seats}
                    onChange={(event) => setDraft({ ...draft, seats: event.target.value })}
                    className="mt-1 dark:border-slate-600 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <Label htmlFor="classroom-max-seats">Maximum seats</Label>
                  <Input
                    id="classroom-max-seats"
                    type="number"
                    min={1}
                    value={draft.maxSeats}
                    onChange={(event) => setDraft({ ...draft, maxSeats: event.target.value })}
                    className="mt-1 dark:border-slate-600 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <Label>Status</Label>
                <Select
                  value={draft.isActive ? "active" : "inactive"}
                  onValueChange={(value) =>
                    setDraft({ ...draft, isActive: value === "active" })
                  }
                >
                  <SelectTrigger className="mt-1 dark:border-slate-600 dark:bg-slate-950">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Facilities</Label>
                <p className="mt-0.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Built into this room — shown as badges on the booking page.
                </p>
                {facilitiesQuery.isLoading ? (
                  <p className="mt-2 text-xs text-slate-500">Loading facilities…</p>
                ) : facilities.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No facility types available.</p>
                ) : (
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {facilities.map((facility) => {
                      const checked = draft.facilityIds.includes(facility.id);
                      return (
                        <label
                          key={facility.id}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                            checked
                              ? "border-steel/40 bg-navy/5 text-slate-900 dark:border-gold/40 dark:bg-gold/10 dark:text-slate-100"
                              : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFacility(facility.id)}
                            className="size-3.5 accent-[#071b3c]"
                          />
                          {facility.name}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {error && <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
            </div>
          )}

          <DialogFooter className="shrink-0">
            <button
              type="button"
              disabled={saveClassroom.isPending}
              onClick={() => setDraft(null)}
              className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-4 font-sans text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Cancel
            </button>
            <WriteButton
              pending={saveClassroom.isPending}
              onClick={() => void save()}
              className="btn-primary h-11 w-full cursor-pointer rounded-xl px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg"
            >
              {saveClassroom.isPending ? "Saving…" : "Save"}
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
