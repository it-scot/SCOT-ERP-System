"use client";

import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Eraser,
  Monitor,
  MousePointerClick,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { BookingComposer } from "@/components/erp/bookings/BookingComposer";
import {
  DayTimeline,
  SelectionSummary,
  type TimelineBlock,
  type TimeSelection,
} from "@/components/erp/bookings/DayTimeline";
import { CancelBookingDialog, MyBookings } from "@/components/erp/bookings/MyBookings";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useCancelBooking,
  useClassrooms,
  useDayBookings,
  useFacilities,
  useMyBookings,
} from "@/hooks/use-bookings";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { ApiError } from "@/lib/api";
import {
  addDateKey,
  bookingWindowOnDate,
  classroomSeatLabel,
  colomboDateKey,
  extraSeatsNote,
  formatDateHeading,
  formatMinutes,
  formatWhen,
  leadTimeLabel,
  slotMissesLeadTime,
  type BookingRecord,
  type ClassroomSummary,
  type FacilitySummary,
} from "@/lib/bookings";

function buildingRank(location: string) {
  const match = /building\s*0*(\d+)/i.exec(location);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function roomsByBuilding(rooms: ClassroomSummary[]) {
  return [...rooms].sort((a, b) => {
    const rank = buildingRank(a.location) - buildingRank(b.location);
    if (rank !== 0) return rank;
    const location = a.location.localeCompare(b.location);
    if (location !== 0) return location;
    return a.name.localeCompare(b.name);
  });
}

function missesLead(date: string, startMin: number, leadHours: number | null, now: Date) {
  if (leadHours == null) return true;
  return slotMissesLeadTime(date, startMin, leadHours, now);
}

function sameRange(current: TimeSelection | null, startMin: number, endMin: number) {
  return current !== null && current.startMin === startMin && current.endMin === endMin;
}

function toBlocks(rows: BookingRecord[], date: string, actorId: string | null, userFilter: string) {
  return rows.flatMap((booking) => {
    if (userFilter && booking.userId !== userFilter) return [];
    const window = bookingWindowOnDate(booking, date);
    if (!window) return [];
    const rowId = booking.type === "CLASSROOM" ? booking.classroomId : booking.facilityTypeId;
    if (!rowId) return [];
    return [
      {
        id: booking.id,
        rowId,
        startMin: window.startMin,
        endMin: window.endMin,
        label: booking.user.fullName,
        detail: [
          `${formatMinutes(window.startMin)}–${formatMinutes(window.endMin)}`,
          extraSeatsNote(booking.seatCount, booking.classroom?.seats),
        ]
          .filter(Boolean)
          .join(" · "),
        mine: booking.userId === actorId,
      } satisfies TimelineBlock,
    ];
  });
}

export function BookingsWorkspace() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const isAdmin = view === "ADMIN_LOGISTICS";
  const userId = actor.user?.id ?? null;
  const [date, setDate] = useState(() => colomboDateKey());
  const [section, setSection] = useState("booking");
  const [tab, setTab] = useState("classrooms");
  const [userFilter, setUserFilter] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [classroomSelection, setClassroomSelection] = useState<TimeSelection | null>(null);
  const [facilitySelection, setFacilitySelection] = useState<TimeSelection | null>(null);
  const [focus, setFocus] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [seatText, setSeatText] = useState("1");

  const classroomsQuery = useClassrooms();
  const facilitiesQuery = useFacilities();
  const settingsQuery = useSettings();
  const mineQuery = useMyBookings(userId);
  const classroomDay = useDayBookings(date, "CLASSROOM");
  const facilityDay = useDayBookings(date, "FACILITY");
  const usersQuery = useUsers();
  const cancel = useCancelBooking(userId);

  useEffect(() => {
    if (!ready) return;
    if (view !== "EMPLOYEE" && view !== "ADMIN_LOGISTICS") router.replace("/");
  }, [ready, router, view]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const classrooms = classroomsQuery.data ?? [];
  const facilities = facilitiesQuery.data ?? [];
  const classroomLeadHours = settingsQuery.data?.classroomLeadTimeHours ?? 0;

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of usersQuery.data ?? []) map.set(user.id, user.fullName);
    for (const booking of [...(classroomDay.data ?? []), ...(facilityDay.data ?? [])]) {
      map.set(booking.userId, booking.user.fullName);
    }
    const needle = userQuery.trim().toLowerCase();
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .filter((user) => !needle || user.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classroomDay.data, facilityDay.data, userQuery, usersQuery.data]);

  const classroomLead = settingsQuery.isSuccess ? classroomLeadHours : null;
  const lastClassroom = useMemo(() => {
    const rows = (mineQuery.data ?? []).filter(
      (booking) => booking.type === "CLASSROOM" && booking.status === "CONFIRMED",
    );
    rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return rows[0] ?? null;
  }, [mineQuery.data]);
  const seatCount = /^\d+$/.test(seatText.trim()) && Number(seatText.trim()) >= 1 ? Number(seatText.trim()) : null;

  useEffect(() => {
    if (!classroomSelection) return;
    if (seatCount == null) {
      setClassroomSelection(null);
      setBookOpen(false);
      return;
    }
    const allowed = new Set(
      classrooms.filter((room) => room.maxSeats >= seatCount).map((room) => room.id),
    );
    const rowIds = classroomSelection.rowIds.filter((id) => allowed.has(id));
    if (rowIds.length === classroomSelection.rowIds.length) return;
    if (rowIds.length === 0) {
      setClassroomSelection(null);
      setBookOpen(false);
      return;
    }
    setClassroomSelection({ ...classroomSelection, rowIds });
  }, [classrooms, classroomSelection, seatCount]);

  useEffect(() => {
    const now = new Date(nowMs);
    const facility = facilities.find((item) => item.id === facilitySelection?.rowIds[0]);
    const facilityLead = !facilitySelection
      ? null
      : facilitySelection.rowIds.length === 0
        ? 0
        : (facility?.leadTimeHours ?? null);
    const classroomStale =
      classroomSelection !== null && missesLead(date, classroomSelection.startMin, classroomLead, now);
    const facilityStale =
      facilitySelection !== null && missesLead(date, facilitySelection.startMin, facilityLead, now);
    if (!classroomStale && !facilityStale) return;
    if (classroomStale) setClassroomSelection(null);
    if (facilityStale) setFacilitySelection(null);
    setBookOpen(false);
  }, [classroomLead, classroomSelection, date, facilities, facilitySelection, nowMs]);

  if (!ready || (view !== "EMPLOYEE" && view !== "ADMIN_LOGISTICS")) {
    return <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />;
  }

  const visibleClassrooms =
    seatCount == null ? [] : classrooms.filter((room) => room.maxSeats >= seatCount);

  const copyLastSlot = () => {
    if (!lastClassroom) return;
    const day = colomboDateKey(new Date(lastClassroom.startDateTime));
    const window = bookingWindowOnDate(lastClassroom, day);
    if (!window) return;
    setDate(day);
    setBookOpen(false);
    setFacilitySelection({ startMin: window.startMin, endMin: window.endMin, rowIds: [] });
  };

  const openBooking = (id: string, rows: BookingRecord[]) => {
    setFocus(rows.find((row) => row.id === id) ?? null);
    setCancelReason("");
  };

  const confirmCancel = async () => {
    if (!focus || !userId || cancelReason.trim().length < 3) return;
    try {
      await cancel.mutateAsync({
        id: focus.id,
        payload: {
          actorUserId: userId,
          actorRole: view,
          cancelledReason: cancelReason.trim(),
        },
      });
      setFocus(null);
      setCancelReason("");
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof Error)) return;
    }
  };

  const canCancelFocus = Boolean(
    focus && focus.status === "CONFIRMED" && (isAdmin || focus.userId === userId),
  );

  const clearClassrooms = () => {
    setClassroomSelection(null);
    setBookOpen(false);
  };
  const clearFacilities = () => {
    setFacilitySelection(null);
    setBookOpen(false);
  };
  const bookingSelection = tab === "facilities" ? facilitySelection : classroomSelection;
  const bookingKind = tab === "facilities" ? "FACILITY" : "CLASSROOM";

  return (
    <>
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] max-w-7xl flex-col lg:min-h-[calc(100dvh-8rem)]">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="Bookings" />

      {!userId && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          This dashboard has no active user yet, so new bookings cannot be saved.
        </p>
      )}

      <section className="flex flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/75">
        <Tabs
          value={section}
          onValueChange={(value) => {
            setSection(value);
            setBookOpen(false);
          }}
          className="flex flex-col"
        >
          <TabsList className="h-auto w-full shrink-0 justify-start gap-6 rounded-none bg-transparent p-0">
            <TabsTrigger
              value="booking"
              className="rounded-none border-b-2 border-transparent px-0 pb-2 text-sm font-bold text-slate-500 shadow-none data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-slate-900 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-slate-100"
            >
              Booking
            </TabsTrigger>
            <TabsTrigger
              value="mine"
              className="rounded-none border-b-2 border-transparent px-0 pb-2 text-sm font-bold text-slate-500 shadow-none data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-slate-900 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-slate-100"
            >
              My Bookings
            </TabsTrigger>
          </TabsList>
          <TabsContent value="booking" className="mt-4 flex flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => {
                setDate((current) => addDateKey(current, -1));
                setClassroomSelection(null);
                setFacilitySelection(null);
                setBookOpen(false);
              }}
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="size-4" />
            </button>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{formatDateHeading(date)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">8:00 AM – 6:00 PM, Asia/Colombo</p>
            </div>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => {
                setDate((current) => addDateKey(current, 1));
                setClassroomSelection(null);
                setFacilitySelection(null);
                setBookOpen(false);
              }}
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setDate(colomboDateKey())}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium dark:border-slate-600"
            >
              Today
            </button>
          </div>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              if (!event.target.value) return;
              setDate(event.target.value);
              setClassroomSelection(null);
              setFacilitySelection(null);
              setBookOpen(false);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-950"
          />
        </div>

        {isAdmin && (
          <div className="mt-4 flex shrink-0 flex-wrap items-end gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Filter by user
              <input
                value={userQuery}
                onChange={(event) => setUserQuery(event.target.value)}
                placeholder="Search name"
                className="mt-1 block h-9 w-44 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-950"
              />
            </label>
            <select
              value={userFilter}
              onChange={(event) => setUserFilter(event.target.value)}
              className="h-9 min-w-48 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-950"
            >
              <option value="">All users</option>
              {userOptions.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value);
            setBookOpen(false);
          }}
          className="mt-4 flex flex-col"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="classrooms">Classrooms</TabsTrigger>
              <TabsTrigger value="facilities">Facilities</TabsTrigger>
            </TabsList>
            {tab === "facilities" && (
              <button
                type="button"
                disabled={!lastClassroom}
                onClick={copyLastSlot}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-600 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Copy last slot
              </button>
            )}
            {tab === "classrooms" && (
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Seats
                <input
                  type="number"
                  min={1}
                  value={seatText}
                  onChange={(event) => setSeatText(event.target.value)}
                  aria-label="Seat count"
                  className="ml-2 h-9 w-20 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-600 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <CircleHelp className="size-3.5" />
              How to book
            </button>
          </div>

          <TabsContent value="classrooms" className="mt-3 flex flex-col">
            <SelectionSummary
              className="mt-3"
              selection={classroomSelection}
              onBook={() => setBookOpen(true)}
              onClear={clearClassrooms}
            />
            <div className="mt-3 h-[38rem] overflow-y-auto">
              <ScheduleStatus
                loading={classroomsQuery.isLoading || classroomDay.isLoading}
                error={classroomsQuery.isError || classroomDay.isError}
                onRetry={() => {
                  void classroomsQuery.refetch();
                  void classroomDay.refetch();
                }}
              />
              {!classroomsQuery.isLoading && !classroomsQuery.isError && (
                <DayTimeline
                  date={date}
                  now={nowMs}
                  rows={roomsByBuilding(visibleClassrooms).map((room) => classroomRow(room, classroomLead))}
                  blocks={toBlocks(classroomDay.data ?? [], date, userId, userFilter)}
                  selection={classroomSelection}
                  emptyLabel={
                    classrooms.length === 0
                      ? "No classrooms are set up yet."
                      : seatCount == null
                        ? "Enter at least 1 seat."
                        : "No classrooms can hold that many seats."
                  }
                  onSelectRange={(rowId, startMin, endMin) => {
                    if (missesLead(date, startMin, classroomLead, new Date(nowMs))) return;
                    setClassroomSelection((current) => ({
                      startMin,
                      endMin,
                      rowIds:
                        sameRange(current, startMin, endMin) || current?.rowIds.includes(rowId)
                          ? Array.from(new Set([...(current?.rowIds ?? []), rowId]))
                          : [rowId],
                    }));
                  }}
                  onClear={clearClassrooms}
                  onToggleRow={(rowId) => {
                    if (classroomSelection?.rowIds.length === 1 && classroomSelection.rowIds[0] === rowId) {
                      setBookOpen(false);
                    }
                    setClassroomSelection((current) => {
                      if (!current) return current;
                      const rowIds = current.rowIds.includes(rowId)
                        ? current.rowIds.filter((id) => id !== rowId)
                        : [...current.rowIds, rowId];
                      return rowIds.length ? { ...current, rowIds } : null;
                    });
                  }}
                  onBlockClick={(id) => openBooking(id, classroomDay.data ?? [])}
                />
              )}
            </div>
          </TabsContent>

          <TabsContent value="facilities" className="mt-3 flex flex-col">
            <SelectionSummary
              className="mt-3"
              selection={facilitySelection}
              bookDisabled={!facilitySelection?.rowIds.length}
              onBook={() => setBookOpen(true)}
              onClear={clearFacilities}
            />
            {facilitySelection && facilitySelection.rowIds.length === 0 && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Choose a facility for this time.</p>
            )}
            <div className="mt-3 h-[38rem] overflow-y-auto">
              <ScheduleStatus
                loading={facilitiesQuery.isLoading || facilityDay.isLoading}
                error={facilitiesQuery.isError || facilityDay.isError}
                onRetry={() => {
                  void facilitiesQuery.refetch();
                  void facilityDay.refetch();
                }}
              />
              {!facilitiesQuery.isLoading && !facilitiesQuery.isError && (
                <DayTimeline
                  date={date}
                  now={nowMs}
                  rows={facilities.map((facility) => facilityRow(facility, facilityDay.data ?? [], date))}
                  blocks={toBlocks(facilityDay.data ?? [], date, userId, userFilter)}
                  selection={facilitySelection}
                  emptyLabel="No facilities are set up yet."
                  onSelectRange={(rowId, startMin, endMin) => {
                    const lead = facilities.find((item) => item.id === rowId)?.leadTimeHours ?? null;
                    const pending =
                      facilitySelection &&
                      facilitySelection.rowIds.length === 0 &&
                      startMin >= facilitySelection.startMin &&
                      startMin < facilitySelection.endMin;
                    const nextStart = pending ? facilitySelection.startMin : startMin;
                    if (missesLead(date, nextStart, lead, new Date(nowMs))) {
                      if (pending) {
                        toast.error("This facility needs more notice than the copied time. Pick a later slot on its row.");
                      }
                      return;
                    }
                    setFacilitySelection(
                      pending
                        ? { startMin: facilitySelection.startMin, endMin: facilitySelection.endMin, rowIds: [rowId] }
                        : { startMin, endMin, rowIds: [rowId] },
                    );
                  }}
                  onClear={clearFacilities}
                  onToggleRow={(rowId) => {
                    if (facilitySelection?.rowIds.includes(rowId)) {
                      setFacilitySelection(null);
                      setBookOpen(false);
                      return;
                    }
                    if (!facilitySelection || facilitySelection.rowIds.length > 0) return;
                    const lead = facilities.find((item) => item.id === rowId)?.leadTimeHours ?? null;
                    if (missesLead(date, facilitySelection.startMin, lead, new Date(nowMs))) {
                      toast.error("This facility needs more notice than the copied time. Pick a later slot on its row.");
                      return;
                    }
                    setFacilitySelection({ ...facilitySelection, rowIds: [rowId] });
                  }}
                  onBlockClick={(id) => openBooking(id, facilityDay.data ?? [])}
                />
              )}
            </div>
          </TabsContent>
        </Tabs>
          </TabsContent>
          <TabsContent value="mine" className="mt-4 overflow-y-auto">
            <MyBookings
              embedded
              bookings={mineQuery.data ?? []}
              loading={mineQuery.isLoading}
              error={mineQuery.isError}
              userId={userId}
              actorRole={view}
              isAdmin={isAdmin}
              onRetry={() => {
                void mineQuery.refetch();
              }}
            />
          </TabsContent>
        </Tabs>
      </section>
    </div>

      <CancelBookingDialog
        booking={canCancelFocus ? focus : null}
        pending={cancel.isPending}
        reason={cancelReason}
        onReason={setCancelReason}
        onClose={() => {
          if (!cancel.isPending) {
            setFocus(null);
            setCancelReason("");
          }
        }}
        onConfirm={() => {
          void confirmCancel();
        }}
      />
      <BookingGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
      {bookingSelection && bookingSelection.rowIds.length > 0 && (
        <BookingComposer
          open={bookOpen}
          kind={bookingKind}
          date={date}
          selection={bookingSelection}
          rooms={classrooms}
          facilities={facilities}
          dayBookings={bookingKind === "FACILITY" ? (facilityDay.data ?? []) : (classroomDay.data ?? [])}
          facilityDayBookings={facilityDay.data ?? []}
          classroomLeadHours={classroomLeadHours}
          classroomLeadReady={settingsQuery.isSuccess}
          seatCount={seatCount ?? 1}
          userId={userId}
          onClose={() => setBookOpen(false)}
          onClear={bookingKind === "FACILITY" ? clearFacilities : clearClassrooms}
        />
      )}
      <Dialog open={Boolean(focus) && !canCancelFocus} onOpenChange={(open) => !open && setFocus(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{focus ? bookingLabel(focus) : "Booking"}</DialogTitle>
            <DialogDescription>
              {focus
                ? `${focus.user.fullName} · ${formatWhen(focus.startDateTime)} – ${formatWhen(focus.endDateTime)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {focus && focus.linkedFacilities?.some((facility) => facility.status === "CONFIRMED" && facility.facilityType) && (
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Facilities:{" "}
              {focus.linkedFacilities
                .filter((facility) => facility.status === "CONFIRMED" && facility.facilityType)
                .map((facility) => facility.facilityType?.name)
                .join(", ")}
            </p>
          )}
          {focus && extraSeatsNote(focus.seatCount, focus.classroom?.seats) && (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              {extraSeatsNote(focus.seatCount, focus.classroom?.seats)}
            </p>
          )}
          {focus?.reason && <p className="text-sm text-slate-700 dark:text-slate-300">{focus.reason}</p>}
          {focus?.status === "CANCELLED" && (
            <p className="text-sm text-rose-700 dark:text-rose-300">
              Cancelled{focus.cancelledReason ? `: ${focus.cancelledReason}` : ""}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const GUIDE_STEPS = [
  {
    icon: MousePointerClick,
    text: "Click a slot, then a later slot on the same row to extend one continuous range.",
  },
  {
    icon: Eraser,
    text: "Click the highlighted range, or Clear selection, to drop it.",
  },
  {
    icon: Building2,
    text: "Click other rooms to book that same time. A facility booking uses one unit.",
  },
  {
    icon: Monitor,
    text: "A classroom with a Projector needs a reason. Add facilities for the same time, or book a longer-notice facility from Facilities with Copy last slot.",
  },
  {
    icon: Clock3,
    text: "Slots earlier than the lead time stay closed. Each facility row shows how far ahead it must be booked.",
  },
] as const;

function BookingGuideDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[min(32rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="font-sans font-bold tracking-tight text-slate-900 dark:text-slate-100">
            How to book
          </DialogTitle>
          <DialogDescription className="text-slate-500 dark:text-slate-400">
            Classrooms and facilities use the same day grid.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-3">
          {GUIDE_STEPS.map((step) => (
            <li key={step.text} className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy text-gold dark:bg-slate-100 dark:text-navy">
                <step.icon className="size-4" aria-hidden />
              </span>
              <p className="pt-1 text-sm text-slate-700 dark:text-slate-300">{step.text}</p>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            Cancel
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function bookingLabel(booking: BookingRecord) {
  if (booking.classroom) return `${booking.classroom.name} · ${booking.classroom.location}`;
  return booking.facilityType?.name ?? "Facility";
}

function classroomRow(room: ClassroomSummary, leadHours: number | null) {
  return {
    id: room.id,
    title: room.name,
    subtitle: room.isActive
      ? classroomSeatLabel(room.seats, room.maxSeats)
      : `${classroomSeatLabel(room.seats, room.maxSeats)} · Inactive`,
    disabled: !room.isActive,
    leadHours,
    tags: room.builtInFacilities.map((facility) => ({
      label: facility.name,
      projector: facility.name === "Projector",
    })),
    group: room.location,
  };
}

function facilityRow(facility: FacilitySummary, bookings: BookingRecord[], date: string) {
  return {
    id: facility.id,
    title: facility.name,
    subtitle: facility.isActive
      ? `${facility.availableQuantity} available · ${leadTimeLabel(facility.leadTimeHours)}`
      : "Inactive",
    disabled: !facility.isActive,
    leadHours: facility.leadTimeHours,
    tags: [
      {
        label: busyLabel(facility, bookings, date),
      },
    ],
  };
}

function busyLabel(facility: FacilitySummary, bookings: BookingRecord[], date: string) {
  const windows = bookings
    .filter((booking) => booking.facilityTypeId === facility.id)
    .map((booking) => bookingWindowOnDate(booking, date))
    .filter((window): window is { startMin: number; endMin: number } => Boolean(window));
  if (windows.length === 0) return `${facility.availableQuantity} free today`;
  return `${windows.length} booking${windows.length === 1 ? "" : "s"} today`;
}

function ScheduleStatus({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading the schedule…</p>;
  if (!error) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
      <span>The schedule could not be loaded.</span>
      <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline">
        Retry
      </button>
    </div>
  );
}
