"use client";

import { CalendarPlus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { BookClassroomDialog } from "@/components/erp/classroom/BookClassroomDialog";
import { BookingDrawer } from "@/components/erp/classroom/BookingDrawer";
import {
  BookingListFilters,
  type BookingListFilterState,
} from "@/components/erp/classroom/BookingListFilters";
import { CalendarDayDialog } from "@/components/erp/classroom/CalendarDayDialog";
import { ClassroomCalendar } from "@/components/erp/classroom/ClassroomCalendar";
import { ClassroomActivityLogPanel } from "@/components/erp/classroom/ClassroomActivityLogPanel";
import { DailyTimelinePanel } from "@/components/erp/classroom/DailyTimelinePanel";
import { RoomsManager } from "@/components/erp/classroom/RoomsManager";
import { WeekendBookingsPanel } from "@/components/erp/classroom/WeekendBookingsPanel";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useAllClassroomBookings,
  useClassroomCalendar,
  useClassroomRooms,
  useDepartmentClassroomBookings,
  useMyClassroomBookings,
} from "@/hooks/use-classroom";
import {
  canBookClassroom,
  canManageRooms,
  canViewAllBookings,
  canViewClassroomActivityLog,
  formatBookingDate,
  formatRoomLabel,
  type BookClassroomPrefill,
  type ClassroomBooking,
  type ClassroomCalendarScope,
  type ClassroomPerson,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

type Tab =
  | "mine"
  | "department"
  | "all"
  | "calendar"
  | "timeline"
  | "weekend"
  | "rooms"
  | "activity";

const EMPTY_LIST_FILTERS: BookingListFilterState = {
  status: "ALL",
  from: "",
  to: "",
  bookerId: "",
  roomId: "",
};

export function ClassroomWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const hasDepartment = Boolean(actor.user?.departmentId);
  const canBook = canBookClassroom(view, hasDepartment);
  const manageRooms = canManageRooms(view);
  const viewAll = canViewAllBookings(view);
  const isHod = view === "HOD";
  const showWeekend = view === "DI" || view === "ADMIN_LOGISTICS";
  const showTimeline = true;
  const showActivityLog = canViewClassroomActivityLog(view);
  const showMyBookings = view === "EMPLOYEE" || view === "HOD" || view === "COO";

  const tabParam = searchParams.get("tab");
  const selectedId = searchParams.get("id");
  const bookFromUrl = searchParams.get("book") === "1";

  const defaultTab: Tab = isHod
    ? "department"
    : viewAll
      ? "all"
      : showMyBookings
        ? "mine"
        : "calendar";

  const activeTab: Tab = useMemo(() => {
    if (tabParam === "rooms" && manageRooms) return "rooms";
    if (tabParam === "weekend" && showWeekend) return "weekend";
    if (tabParam === "timeline" && showTimeline) return "timeline";
    if (tabParam === "activity" && showActivityLog) return "activity";
    if (tabParam === "all" && viewAll) return "all";
    if (tabParam === "department" && isHod) return "department";
    if (tabParam === "calendar") return "calendar";
    if (tabParam === "mine" && showMyBookings) return "mine";
    if (
      tabParam === "rooms" ||
      tabParam === "all" ||
      tabParam === "department" ||
      tabParam === "weekend" ||
      tabParam === "timeline" ||
      tabParam === "activity" ||
      tabParam === "mine"
    ) {
      return defaultTab;
    }
    return defaultTab;
  }, [
    tabParam,
    manageRooms,
    viewAll,
    isHod,
    defaultTab,
    showWeekend,
    showTimeline,
    showActivityLog,
    showMyBookings,
  ]);

  const [bookOpen, setBookOpen] = useState(false);
  const [bookPrefill, setBookPrefill] = useState<BookClassroomPrefill | null>(
    null,
  );
  const [dayISO, setDayISO] = useState<string | null>(null);
  const [listFilters, setListFilters] =
    useState<BookingListFilterState>(EMPTY_LIST_FILTERS);
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [calScope, setCalScope] = useState<ClassroomCalendarScope>("ALL");

  // Admins never use My bookings calendar scope.
  useEffect(() => {
    if (!showMyBookings && calScope === "MINE") setCalScope("ALL");
  }, [showMyBookings, calScope]);

  const showListFilters =
    activeTab === "mine" ||
    activeTab === "department" ||
    activeTab === "all";

  /** Status / date / room via API; booker applied client-side so dropdown options stay stable. */
  const filters = useMemo(
    () => ({
      status: listFilters.status === "ALL" ? undefined : listFilters.status,
      from: listFilters.from || undefined,
      to: listFilters.to || undefined,
      roomId: listFilters.roomId || undefined,
    }),
    [listFilters.status, listFilters.from, listFilters.to, listFilters.roomId],
  );

  const roomsQuery = useClassroomRooms(false);

  const mine = useMyClassroomBookings(
    activeTab === "mine" ? userId : null,
    filters,
  );
  const department = useDepartmentClassroomBookings(
    isHod && activeTab === "department" ? userId : null,
    filters,
  );
  const all = useAllClassroomBookings(
    userId,
    view,
    filters,
    viewAll && activeTab === "all",
  );
  const calendar = useClassroomCalendar(
    userId,
    view,
    calYear,
    calMonth,
    calScope,
    undefined,
    undefined,
    activeTab === "calendar",
  );
  /** Always load campus-wide confirmed bookings for day popup list + free/busy timeline. */
  const calendarAll = useClassroomCalendar(
    userId,
    view,
    calYear,
    calMonth,
    "ALL",
    undefined,
    undefined,
    activeTab === "calendar",
  );

  const listRaw: ClassroomBooking[] =
    activeTab === "mine"
      ? (mine.data ?? [])
      : activeTab === "department"
        ? (department.data ?? [])
        : activeTab === "all"
          ? (all.data ?? [])
          : [];

  const bookerOptions = useMemo(() => {
    const map = new Map<string, ClassroomPerson>();
    for (const row of listRaw) {
      map.set(row.booker.id, row.booker);
    }
    return Array.from(map.values());
  }, [listRaw]);

  const list = useMemo(() => {
    if (!listFilters.bookerId) return listRaw;
    return listRaw.filter((row) => row.bookerId === listFilters.bookerId);
  }, [listRaw, listFilters.bookerId]);

  const selected = useMemo(() => {
    const pools = [
      ...(mine.data ?? []),
      ...(department.data ?? []),
      ...(all.data ?? []),
      ...(calendar.data ?? []),
      ...(calendarAll.data ?? []),
    ];
    return pools.find((b) => b.id === selectedId) ?? null;
  }, [
    all.data,
    calendar.data,
    calendarAll.data,
    department.data,
    mine.data,
    selectedId,
  ]);

  useEffect(() => {
    if (bookFromUrl && canBook) {
      setBookPrefill(null);
      setBookOpen(true);
    }
  }, [bookFromUrl, canBook]);

  const setTab = (tab: Tab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    params.delete("id");
    setListFilters(EMPTY_LIST_FILTERS);
    router.push(`/classroom?${params.toString()}`);
  };

  const openBooking = (row: ClassroomBooking) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("id", row.id);
    if (!params.get("tab")) params.set("tab", activeTab);
    router.push(`/classroom?${params.toString()}`);
  };

  const closeDrawer = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");
    router.push(`/classroom?${params.toString()}`);
  };

  const openBook = (prefill?: BookClassroomPrefill | null) => {
    setBookPrefill(prefill ?? null);
    setBookOpen(true);
  };

  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "mine", label: "My bookings", show: showMyBookings },
    { id: "department", label: "Department", show: isHod },
    { id: "all", label: "All bookings", show: viewAll },
    { id: "calendar", label: "Calendar", show: true },
    { id: "timeline", label: "Daily timeline", show: showTimeline },
    { id: "weekend", label: "Weekend", show: showWeekend },
    { id: "rooms", label: "Rooms", show: manageRooms },
    { id: "activity", label: "Activity Log", show: showActivityLog },
  ];

  if (!ready || !userId) {
    return <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />;
  }

  const listLoading =
    (activeTab === "mine" && mine.isLoading) ||
    (activeTab === "department" && department.isLoading) ||
    (activeTab === "all" && all.isLoading);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={actor.workspace.eyebrow} title="Classroom">
        {canBook && (
          <button
            type="button"
            onClick={() => openBook(null)}
            className="btn-primary flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <CalendarPlus className="size-4" />
            Book classroom
          </button>
        )}
      </PageHeader>

      <div className="sticky top-16 z-20 -mx-1 space-y-3 border-b border-slate-200/60 bg-[#f0f3ff]/95 px-1 py-3 backdrop-blur-md dark:border-border dark:bg-background/95">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl bg-white/80 p-1 dark:bg-card/80">
            {tabs
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    activeTab === t.id
                      ? "bg-[#071b3c] text-white dark:bg-[#224c94]"
                      : "text-slate-600 hover:bg-muted dark:text-slate-300",
                  )}
                >
                  {t.label}
                </button>
              ))}
          </div>
        </div>
        {showListFilters && (
          <BookingListFilters
            value={listFilters}
            onChange={setListFilters}
            bookers={bookerOptions}
            rooms={roomsQuery.data ?? []}
            bookersLoading={listLoading}
            roomsLoading={roomsQuery.isLoading}
          />
        )}
      </div>

      {activeTab === "rooms" && manageRooms && (
        <RoomsManager actorUserId={userId} actorRole={view} />
      )}

      {activeTab === "weekend" && showWeekend && (
        <WeekendBookingsPanel
          actorUserId={userId}
          actorRole={view}
          onSelect={openBooking}
        />
      )}

      {activeTab === "timeline" && showTimeline && (
        <DailyTimelinePanel
          actorUserId={userId}
          actorRole={view}
          onSelect={openBooking}
        />
      )}

      {activeTab === "activity" && showActivityLog && (
        <ClassroomActivityLogPanel actorUserId={userId} actorRole={view} />
      )}

      {activeTab === "calendar" && (
        <ClassroomCalendar
          year={calYear}
          month={calMonth}
          bookings={calendar.data ?? []}
          actorUserId={userId}
          scope={calScope}
          onScopeChange={setCalScope}
          showMyBookingsScope={showMyBookings}
          showDepartmentFilter={showMyBookings && hasDepartment}
          loading={calendar.isFetching && !calendar.isLoading}
          onDayClick={setDayISO}
          onPrev={() => {
            if (calMonth === 1) {
              setCalYear((y) => y - 1);
              setCalMonth(12);
            } else setCalMonth((m) => m - 1);
          }}
          onNext={() => {
            if (calMonth === 12) {
              setCalYear((y) => y + 1);
              setCalMonth(1);
            } else setCalMonth((m) => m + 1);
          }}
        />
      )}

      {(activeTab === "mine" ||
        activeTab === "department" ||
        activeTab === "all") && (
        <>
          {listLoading && (
            <div className="h-48 animate-pulse rounded-2xl bg-muted" />
          )}
          {!listLoading && list.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center dark:border-border">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No bookings found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {listFilters.status !== "ALL" ||
                listFilters.from ||
                listFilters.to ||
                listFilters.bookerId ||
                listFilters.roomId
                  ? "Try clearing or adjusting the filters above."
                  : canBook
                    ? "Book a classroom at least 2 days in advance."
                    : "Nothing to show yet."}
              </p>
            </div>
          )}
          {!listLoading && list.length > 0 && (
            <>
              <div
                className={cn(
                  "hidden max-h-[calc(100vh-20rem)] overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm md:block",
                  "dark:border-border dark:bg-card/90",
                )}
              >
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b bg-slate-50/95 text-xs uppercase tracking-wide text-slate-500 backdrop-blur-sm dark:bg-muted/95 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Time</th>
                      <th className="px-4 py-3 font-medium">Rooms</th>
                      <th className="px-4 py-3 font-medium">Booker</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => openBooking(row)}
                        className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50/80 dark:border-border/60 dark:hover:bg-muted/30"
                      >
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-100">
                          {formatBookingDate(row.date)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {row.startTime}–{row.endTime}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                          {row.rooms.map((r) => formatRoomLabel(r.room)).join(", ")}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                          {row.booker.fullName}
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {row.department.name}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid max-h-[calc(100vh-20rem)] gap-3 overflow-y-auto md:hidden">
                {list.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => openBooking(row)}
                    className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-left shadow-sm transition-all hover:shadow-md dark:border-border dark:bg-card/90"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {formatBookingDate(row.date)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.startTime}–{row.endTime}
                        </p>
                      </div>
                      <StatusBadge status={row.status} />
                    </div>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                      {row.rooms.map((r) => formatRoomLabel(r.room)).join(", ")}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {row.booker.fullName} · {row.department.name}
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <BookingDrawer
        booking={selected}
        actorUserId={userId}
        actorRole={view}
        onClose={closeDrawer}
      />

      <CalendarDayDialog
        open={Boolean(dayISO)}
        dateISO={dayISO}
        bookings={calendarAll.data ?? calendar.data ?? []}
        actorUserId={userId}
        canBook={canBook}
        onClose={() => setDayISO(null)}
        onSelectBooking={openBooking}
        onBook={(prefill) => openBook(prefill)}
      />

      <BookClassroomDialog
        open={bookOpen}
        bookerId={userId}
        departmentName={actor.user?.department?.name}
        actorRole={view}
        prefill={bookPrefill}
        onClose={() => {
          setBookOpen(false);
          setBookPrefill(null);
          if (bookFromUrl) {
            const params = new URLSearchParams(searchParams.toString());
            params.delete("book");
            router.replace(`/classroom?${params.toString()}`);
          }
        }}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: ClassroomBookingStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-3 py-1 text-xs font-medium",
        status === "CONFIRMED"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
      )}
    >
      {status === "CONFIRMED" ? "Confirmed" : "Cancelled"}
    </span>
  );
}
