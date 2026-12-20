"use client";

import { Building2, DoorOpen, LayoutGrid, List, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { WriteButton } from "@/components/erp/WriteButton";
import { ClassroomFacilityBadges } from "@/components/erp/classrooms/ClassroomFacilityBadges";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import {
  AlertDialog,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useBuildings,
  useClassrooms,
  useCreateBuilding,
  useDeleteBuilding,
  useDeleteClassroom,
  useFacilities,
  useSaveClassroom,
  useUpdateBuilding,
} from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  classroomSeatLabel,
  type BuildingSummary,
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

function errorMessage(caught: unknown, fallback: string) {
  if (caught instanceof ApiError || caught instanceof Error) return caught.message;
  return fallback;
}

export function ClassroomsWorkspace() {
  const router = useRouter();
  const { view } = useDashboardView();
  const actor = useDashboardActor();
  const classroomsQuery = useClassrooms();
  const buildingsQuery = useBuildings();
  const facilitiesQuery = useFacilities();
  const saveClassroom = useSaveClassroom();
  const deleteClassroom = useDeleteClassroom();
  const createBuilding = useCreateBuilding();
  const updateBuilding = useUpdateBuilding();
  const deleteBuilding = useDeleteBuilding();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [buildingFilter, setBuildingFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"cards" | "list">("cards");
  const [activeTab, setActiveTab] = useState<"classrooms" | "buildings">("classrooms");
  const [creatingBuilding, setCreatingBuilding] = useState(false);
  const [newBuildingName, setNewBuildingName] = useState("");
  const [buildingError, setBuildingError] = useState<string | null>(null);
  const [buildingDraft, setBuildingDraft] = useState<{ id: string | null; name: string } | null>(
    null,
  );
  const [buildingModalError, setBuildingModalError] = useState<string | null>(null);
  const [pendingClassroomDelete, setPendingClassroomDelete] = useState<ClassroomSummary | null>(
    null,
  );
  const [pendingBuildingDelete, setPendingBuildingDelete] = useState<BuildingSummary | null>(null);

  useEffect(() => {
    if (actor.query.isLoading) return;
    if (!canManageClassrooms(view)) router.replace("/");
  }, [actor.query.isLoading, router, view]);

  const facilities = useMemo(
    () => assignableFacilities(facilitiesQuery.data ?? []),
    [facilitiesQuery.data],
  );
  const rooms = useMemo(() => {
    let list = [...(classroomsQuery.data ?? [])].sort((a, b) => {
      const building = a.location.localeCompare(b.location);
      if (building !== 0) return building;
      return a.name.localeCompare(b.name);
    });
    if (statusFilter === "active") list = list.filter((room) => room.isActive);
    if (statusFilter === "inactive") list = list.filter((room) => !room.isActive);
    if (buildingFilter !== "all") {
      list = list.filter((room) => room.location.trim() === buildingFilter);
    }
    return list;
  }, [buildingFilter, classroomsQuery.data, statusFilter]);

  const buildings = useMemo(
    () => [...(buildingsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [buildingsQuery.data],
  );

  const roomCountByBuilding = useMemo(() => {
    const counts = new Map<string, number>();
    for (const room of classroomsQuery.data ?? []) {
      const key = room.location.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [classroomsQuery.data]);

  const busy =
    saveClassroom.isPending ||
    deleteClassroom.isPending ||
    createBuilding.isPending ||
    updateBuilding.isPending ||
    deleteBuilding.isPending;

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

  const addBuilding = async () => {
    const name = newBuildingName.trim();
    if (!name) {
      setBuildingError("Building name is required");
      return;
    }
    if (name.length > 120) {
      setBuildingError("Building name is too long");
      return;
    }
    const exists = buildings.some((building) => building.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      setBuildingError("That building already exists");
      return;
    }
    setBuildingError(null);
    try {
      const created = await createBuilding.mutateAsync({ actorRole: view, name });
      setDraft((current) => (current ? { ...current, location: created.name } : current));
      resetBuildingCreate();
      toast.success("Building added");
    } catch (caught) {
      const message = errorMessage(caught, "Could not add the building");
      setBuildingError(message);
      toast.error(message);
    }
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
      const message = errorMessage(caught, "Could not save the classroom");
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
      toast.error(errorMessage(caught, "Could not update status"));
    }
  };

  const confirmDeleteClassroom = async () => {
    if (!pendingClassroomDelete) return;
    try {
      await deleteClassroom.mutateAsync({
        id: pendingClassroomDelete.id,
        actorRole: view,
      });
      toast.success("Classroom deleted");
      if (draft?.id === pendingClassroomDelete.id) setDraft(null);
      setPendingClassroomDelete(null);
    } catch (caught) {
      const message = errorMessage(caught, "Could not delete the classroom");
      toast.error(message);
      setPendingClassroomDelete(null);
    }
  };

  const confirmDeleteBuilding = async () => {
    if (!pendingBuildingDelete) return;
    try {
      await deleteBuilding.mutateAsync({
        id: pendingBuildingDelete.id,
        actorRole: view,
      });
      toast.success("Building deleted");
      if (draft?.location === pendingBuildingDelete.name) {
        setDraft((current) => (current ? { ...current, location: "" } : current));
      }
      if (buildingFilter === pendingBuildingDelete.name) {
        setBuildingFilter("all");
      }
      setPendingBuildingDelete(null);
    } catch (caught) {
      const message = errorMessage(caught, "Could not delete the building");
      toast.error(message);
      setPendingBuildingDelete(null);
    }
  };

  const openNewBuilding = () => {
    setBuildingModalError(null);
    setBuildingDraft({ id: null, name: "" });
  };

  const openEditBuilding = (building: BuildingSummary) => {
    setBuildingModalError(null);
    setBuildingDraft({ id: building.id, name: building.name });
  };

  const saveBuildingModal = async () => {
    if (!buildingDraft) return;
    const name = buildingDraft.name.trim();
    if (!name) {
      setBuildingModalError("Building name is required");
      return;
    }
    if (name.length > 120) {
      setBuildingModalError("Building name is too long");
      return;
    }
    const duplicate = buildings.some(
      (b) => b.id !== buildingDraft.id && b.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      setBuildingModalError("That building already exists");
      return;
    }
    setBuildingModalError(null);
    try {
      if (buildingDraft.id) {
        const previous = buildings.find((b) => b.id === buildingDraft.id);
        const updated = await updateBuilding.mutateAsync({
          id: buildingDraft.id,
          actorRole: view,
          name,
        });
        if (previous && buildingFilter === previous.name) {
          setBuildingFilter(updated.name);
        }
        toast.success("Building updated");
      } else {
        await createBuilding.mutateAsync({ actorRole: view, name });
        toast.success("Building added");
      }
      setBuildingDraft(null);
    } catch (caught) {
      const message = errorMessage(
        caught,
        buildingDraft.id ? "Could not update the building" : "Could not add the building",
      );
      setBuildingModalError(message);
      toast.error(message);
    }
  };

  if (!canManageClassrooms(view)) {
    return <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-7rem)] max-w-5xl flex-col overflow-hidden lg:h-[calc(100dvh-8rem)]">
      <div className="shrink-0 space-y-2">
        <PageHeader eyebrow={actor.workspace.eyebrow} title="Classrooms">
          {activeTab === "classrooms" ? (
            <WriteButton
              pending={busy}
              onClick={openNew}
              className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus className="size-4" />
              Add classroom
            </WriteButton>
          ) : (
            <WriteButton
              pending={busy}
              onClick={openNewBuilding}
              className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus className="size-4" />
              Add building
            </WriteButton>
          )}
        </PageHeader>
        <p className="font-sans text-sm text-slate-500 dark:text-slate-400">
          Manage rooms for Bookings. Inactive classrooms stay off the booking calendar. Built-in
          facilities show as badges when staff book. Buildings with classrooms assigned cannot be
          deleted.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as typeof activeTab)}
        className="mt-4 flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="h-auto w-full shrink-0 justify-start gap-6 rounded-none bg-transparent p-0">
          <TabsTrigger
            value="classrooms"
            className="rounded-none border-b-2 border-transparent px-0 pb-2 text-sm font-bold text-slate-500 shadow-none data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-slate-900 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-slate-100"
          >
            Classrooms
          </TabsTrigger>
          <TabsTrigger
            value="buildings"
            className="rounded-none border-b-2 border-transparent px-0 pb-2 text-sm font-bold text-slate-500 shadow-none data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-slate-900 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-slate-100"
          >
            Buildings
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="classrooms"
          className="mt-3 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Label className="sr-only">Status filter</Label>
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
              >
                <SelectTrigger className="h-9 w-36 sm:w-40 dark:border-slate-600 dark:bg-slate-950">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <Label className="sr-only">Building filter</Label>
              <Select value={buildingFilter} onValueChange={setBuildingFilter}>
                <SelectTrigger className="h-9 w-44 sm:w-52 dark:border-slate-600 dark:bg-slate-950">
                  <SelectValue placeholder="All buildings" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All buildings</SelectItem>
                  {buildings.map((building) => (
                    <SelectItem key={building.id} value={building.name}>
                      {building.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div
              className="inline-flex shrink-0 rounded-xl border border-slate-200/80 bg-muted/40 p-1 dark:border-slate-700 dark:bg-muted/30"
              role="group"
              aria-label="Classrooms layout"
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer",
                  viewMode === "cards"
                    ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
                    : "text-slate-500 hover:bg-muted hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                )}
              >
                <LayoutGrid className="size-3.5" />
                Cards
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer",
                  viewMode === "list"
                    ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
                    : "text-slate-500 hover:bg-muted hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                )}
              >
                <List className="size-3.5" />
                List
              </button>
            </div>
          </div>

          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pr-1">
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
                  Add a classroom or clear the active filters.
                </p>
              </div>
            ) : viewMode === "cards" ? (
              <ul className="space-y-3 pb-2">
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
                        <ClassroomFacilityBadges
                          facilities={room.builtInFacilities}
                          emptyLabel="No built-in facilities"
                        />
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEdit(room)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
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
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingClassroomDelete(room)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/75">
                <div className="custom-scrollbar overflow-x-auto">
                  <table className="w-full min-w-[640px] font-sans text-sm text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-50/90 text-left text-[11px] tracking-wider text-slate-500 uppercase dark:bg-muted/40 dark:text-slate-400">
                      <tr className="border-b border-slate-200/80 dark:border-slate-700/80">
                        <th className="px-4 py-2.5 font-medium">Room</th>
                        <th className="px-4 py-2.5 font-medium">Building</th>
                        <th className="px-4 py-2.5 font-medium">Capacity</th>
                        <th className="px-4 py-2.5 font-medium">Facilities</th>
                        <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rooms.map((room) => (
                        <tr
                          key={room.id}
                          className="border-b border-slate-100 last:border-0 transition-colors hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {room.name}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                  room.isActive
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
                                )}
                              >
                                {room.isActive ? "Active" : "Inactive"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                            {room.location}
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-600 dark:text-slate-400">
                            {classroomSeatLabel(room.seats, room.maxSeats)}
                          </td>
                          <td className="px-4 py-3">
                            <ClassroomFacilityBadges
                              facilities={room.builtInFacilities}
                              emptyLabel="None"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEdit(room)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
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
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setPendingClassroomDelete(room)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                              >
                                <Trash2 className="size-3.5" />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent
          value="buildings"
          className="mt-3 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pr-1">
            {buildingsQuery.isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="h-24 animate-pulse rounded-2xl bg-muted" />
                <div className="h-24 animate-pulse rounded-2xl bg-muted" />
              </div>
            ) : buildingsQuery.isError ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-4 text-center dark:border-rose-900 dark:bg-rose-950/30">
                <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
                  Could not load buildings.
                </p>
                <button
                  type="button"
                  onClick={() => void buildingsQuery.refetch()}
                  className="mt-2 h-8 cursor-pointer rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  Try again
                </button>
              </div>
            ) : buildings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-14 text-center dark:border-slate-600">
                <Building2 className="mx-auto size-8 text-slate-400 dark:text-slate-500" />
                <p className="mt-2 font-sans text-sm font-medium text-slate-700 dark:text-slate-200">
                  No buildings yet
                </p>
                <p className="mx-auto mt-1 max-w-sm font-sans text-xs text-slate-500 dark:text-slate-400">
                  Add a building to group classrooms on the booking schedule.
                </p>
              </div>
            ) : (
              <ul className="grid gap-3 pb-2 sm:grid-cols-2">
                {buildings.map((building) => {
                  const roomCount = roomCountByBuilding.get(building.name) ?? 0;
                  return (
                    <li
                      key={building.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm transition-all duration-200 hover:shadow-md dark:border-slate-700/80 dark:bg-slate-900/75"
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy/8 text-navy dark:bg-gold/15 dark:text-gold">
                          <Building2 className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                            {building.name}
                          </h3>
                          <p className="mt-1 inline-flex items-center gap-1.5 font-sans text-xs text-slate-500 dark:text-slate-400">
                            <DoorOpen className="size-3.5 shrink-0" />
                            {roomCount === 0
                              ? "No classrooms assigned"
                              : `${roomCount} classroom${roomCount === 1 ? "" : "s"}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditBuilding(building)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingBuildingDelete(building)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog
        open={draft !== null}
        onOpenChange={(open) => {
          if (open || busy) return;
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
                      <SelectItem key={building.id} value={building.name}>
                        {building.name}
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
                          void addBuilding();
                        }
                      }}
                      className="dark:border-slate-600 dark:bg-slate-950"
                      placeholder="e.g. Building 03"
                    />
                    {buildingError && (
                      <p className="text-xs text-rose-700 dark:text-rose-300">{buildingError}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <WriteButton
                        pending={createBuilding.isPending}
                        onClick={() => void addBuilding()}
                        className="btn-primary h-8 cursor-pointer rounded-lg px-3 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
                      >
                        {createBuilding.isPending ? "Adding…" : "Add building"}
                      </WriteButton>
                      <button
                        type="button"
                        disabled={createBuilding.isPending}
                        onClick={() => {
                          resetBuildingCreate();
                        }}
                        className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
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

          <DialogFooter className="shrink-0 flex-col gap-2 sm:flex-row sm:justify-between">
            {draft?.id ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const room = (classroomsQuery.data ?? []).find((row) => row.id === draft.id);
                  if (room) setPendingClassroomDelete(room);
                }}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 font-sans text-sm font-medium text-rose-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 sm:h-9 sm:w-auto sm:rounded-lg dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="size-3.5" />
                Delete
              </button>
            ) : (
              <span className="hidden sm:block" />
            )}
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <button
                type="button"
                disabled={busy}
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
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingClassroomDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteClassroom.isPending) setPendingClassroomDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-sans text-slate-900 dark:text-slate-100">
              Delete classroom?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-sans text-slate-500 dark:text-slate-400">
              {pendingClassroomDelete
                ? `“${pendingClassroomDelete.name}” will be removed permanently. This is blocked if the room has any bookings.`
                : "This classroom will be removed permanently."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteClassroom.isPending}
              className="cursor-pointer dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Keep classroom
            </AlertDialogCancel>
            <WriteButton
              pending={deleteClassroom.isPending}
              onClick={() => void confirmDeleteClassroom()}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-rose-200 bg-rose-600 px-4 font-sans text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg dark:border-rose-800"
            >
              {deleteClassroom.isPending ? "Deleting…" : "Delete classroom"}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingBuildingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteBuilding.isPending) setPendingBuildingDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-sans text-slate-900 dark:text-slate-100">
              Delete building?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-sans text-slate-500 dark:text-slate-400">
              {pendingBuildingDelete
                ? `“${pendingBuildingDelete.name}” will be removed. This is blocked while any classroom is still assigned to it.`
                : "This building will be removed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteBuilding.isPending}
              className="cursor-pointer dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Keep building
            </AlertDialogCancel>
            <WriteButton
              pending={deleteBuilding.isPending}
              onClick={() => void confirmDeleteBuilding()}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-rose-200 bg-rose-600 px-4 font-sans text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-9 sm:w-auto sm:rounded-lg dark:border-rose-800"
            >
              {deleteBuilding.isPending ? "Deleting…" : "Delete building"}
            </WriteButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={buildingDraft !== null}
        onOpenChange={(open) => {
          if (open || createBuilding.isPending || updateBuilding.isPending) return;
          setBuildingDraft(null);
          setBuildingModalError(null);
        }}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200/80 px-4 py-4 pr-12 sm:px-6 dark:border-slate-700">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {buildingDraft?.id ? "Edit building" : "Add building"}
              </DialogTitle>
              <DialogDescription className="text-slate-500 dark:text-slate-400">
                {buildingDraft?.id
                  ? "Renaming a building also updates all classrooms assigned to it."
                  : "Create a building to group classrooms on Bookings."}
              </DialogDescription>
            </DialogHeader>
          </div>
          {buildingDraft && (
            <div className="space-y-3 px-4 py-4 sm:px-6">
              <div>
                <Label htmlFor="building-modal-name">Building name</Label>
                <Input
                  id="building-modal-name"
                  value={buildingDraft.name}
                  maxLength={120}
                  onChange={(event) => {
                    setBuildingDraft({ ...buildingDraft, name: event.target.value });
                    setBuildingModalError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void saveBuildingModal();
                    }
                  }}
                  placeholder="e.g. Building 03"
                  className="mt-1 dark:border-slate-600 dark:bg-slate-950"
                />
              </div>
              {buildingModalError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-sans text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {buildingModalError}
                </p>
              )}
            </div>
          )}
          <DialogFooter className="shrink-0">
            <button
              type="button"
              disabled={createBuilding.isPending || updateBuilding.isPending}
              onClick={() => {
                setBuildingDraft(null);
                setBuildingModalError(null);
              }}
              className="cursor-pointer border border-slate-200 bg-white px-4 font-sans text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
            >
              Cancel
            </button>
            <WriteButton
              pending={createBuilding.isPending || updateBuilding.isPending}
              onClick={() => void saveBuildingModal()}
              className="btn-primary cursor-pointer px-4 font-sans text-sm font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {createBuilding.isPending || updateBuilding.isPending
                ? "Saving…"
                : buildingDraft?.id
                  ? "Save changes"
                  : "Add building"}
            </WriteButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
