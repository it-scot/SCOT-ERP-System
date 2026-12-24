"use client";

import {
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  Eraser,
  ArrowLeft,
  Link2,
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
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/erp/AppShell";
import { ClassroomBookingDialog } from "@/components/erp/bookings/ClassroomBookingDialog";
import {
  DayTimeline,
  SelectionSummary,
  type TimelineBlock,
  type TimeSelection,
} from "@/components/erp/bookings/DayTimeline";
import {
  FacilityLinkPanel,
  FacilityModeChoice,
  upcomingClassroomBookings,
} from "@/components/erp/bookings/FacilityLinkPanel";
import { FacilityBookingDialog } from "@/components/erp/bookings/FacilityBookingDialog";
import { AllBookings } from "@/components/erp/bookings/AllBookings";
import { BookingDetailDialog } from "@/components/erp/bookings/BookingDetailView";
import { BookingMonthCalendar } from "@/components/erp/bookings/BookingMonthCalendar";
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
  useRangeBookings,
} from "@/hooks/use-bookings";
import { useManagedHolidays } from "@/hooks/use-managed-holidays";
import { isHolidayVisibleForStaff } from "@/lib/managed-holidays";
import { useSettings } from "@/hooks/use-settings";
import { useUsers } from "@/hooks/use-users";
import { ApiError } from "@/lib/api";
import {
  addDateKey,
  addMonthsKey,
  bookingWindowOnDate,
  classroomSeatLabel,
  colomboDateKey,
  extraSeatsNote,
  fetchBookingsInRange,
  fetchBookingsOnDate,
  formatDateHeading,
  formatMinutes,
  formatMonthHeading,
  leadTimeLabel,
  monthEndKey,
  monthStartKey,
  slotMissesLeadTime,
  type BookingRecord,
  type ClassroomSummary,
  type FacilitySummary,
} from "@/lib/bookings";
import {
  downloadClassroomBookingsPdf,
  downloadFacilityBookingsPdf,
} from "@/lib/booking-report-pdf";
import { formatStaffCardName } from "@/lib/users";
import { canAccessBookings, canManageBookingOps } from "@/lib/dashboard-view";
import { bookingBlockedDateSet } from "@/lib/managed-holidays";
import { cn } from "@/lib/utils";

type CalendarViewMode = "day" | "month";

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

type FacilityMode = "choose" | "link" | "separate";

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
        label: formatStaffCardName(booking.user),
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
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const isAdmin = view === "ADMIN_LOGISTICS";
  const canOps = canManageBookingOps(view);
  const userId = actor.user?.id ?? null;
  const dateFromQuery = searchParams.get("date");
  const [date, setDate] = useState(() => colomboDateKey());
  const [calendarView, setCalendarView] = useState<CalendarViewMode>("day");
  const [section, setSection] = useState("booking");
  // Only Admin & Logistics may see All Bookings; anyone else lands back on the booking tab.
  const activeSection = section === "all" && !isAdmin ? "booking" : section;
  const [tab, setTab] = useState("classrooms");
  const [userFilter, setUserFilter] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [classroomSelection, setClassroomSelection] = useState<TimeSelection | null>(null);
  const [facilitySelection, setFacilitySelection] = useState<TimeSelection | null>(null);
  const [focus, setFocus] = useState<BookingRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [exportingClassroomPdf, setExportingClassroomPdf] = useState(false);
  const [facilityPdfOpen, setFacilityPdfOpen] = useState(false);
  const [facilityPdfId, setFacilityPdfId] = useState("ALL");
  const [facilityPdfFrom, setFacilityPdfFrom] = useState(() => colomboDateKey());
  const [facilityPdfTo, setFacilityPdfTo] = useState(() => colomboDateKey());
  const [exportingFacilityPdf, setExportingFacilityPdf] = useState(false);
  const [facilityMode, setFacilityMode] = useState<FacilityMode>("choose");
  /** When opening link flow from a booking detail, keep that classroom booking selected. */
  const [linkPrefill, setLinkPrefill] = useState<BookingRecord | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Overview “Make Booking” deep-links with ?date=YYYY-MM-DD (day view).
  useEffect(() => {
    if (!dateFromQuery || !/^\d{4}-\d{2}-\d{2}$/.test(dateFromQuery)) return;
    setDate(dateFromQuery);
    setCalendarView("day");
  }, [dateFromQuery]);

  const monthFrom = monthStartKey(date);
  const monthTo = monthEndKey(date);
  const holidayFrom = addDateKey(monthFrom, -7);
  const holidayTo = addDateKey(monthTo, 7);
  const showMonth = calendarView === "month";

  const classroomsQuery = useClassrooms();
  const facilitiesQuery = useFacilities();
  const settingsQuery = useSettings();
  const mineQuery = useMyBookings(userId);
  const classroomDay = useDayBookings(date, "CLASSROOM");
  const facilityDay = useDayBookings(date, "FACILITY");
  const classroomMonth = useRangeBookings(monthFrom, monthTo, "CLASSROOM", showMonth);
  const facilityMonth = useRangeBookings(monthFrom, monthTo, "FACILITY", showMonth);
  const managedHolidaysQuery = useManagedHolidays({ from: holidayFrom, to: holidayTo });
  const usersQuery = useUsers();
  const cancel = useCancelBooking(userId);
  const managedHolidays = useMemo(
    () =>
      (managedHolidaysQuery.data ?? []).filter((holiday) =>
        isHolidayVisibleForStaff(holiday, actor.user),
      ),
    [managedHolidaysQuery.data, actor.user],
  );
  const bookingBlockedDates = useMemo(
    () => bookingBlockedDateSet(managedHolidays),
    [managedHolidays],
  );
  const dayBookingClosed = bookingBlockedDates.has(date);

  useEffect(() => {
    if (!ready) return;
    if (!canAccessBookings(view)) router.replace("/");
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
    for (const user of usersQuery.data ?? []) map.set(user.id, formatStaffCardName(user));
    for (const booking of [...(classroomDay.data ?? []), ...(facilityDay.data ?? [])]) {
      map.set(booking.userId, formatStaffCardName(booking.user));
    }
    const needle = userQuery.trim().toLowerCase();
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .filter((user) => !needle || user.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classroomDay.data, facilityDay.data, userQuery, usersQuery.data]);

  const classroomLead = settingsQuery.isSuccess ? classroomLeadHours : null;
  const linkableBookings = useMemo(() => {
    const rows = upcomingClassroomBookings(mineQuery.data ?? [], nowMs);
    if (!linkPrefill) return rows;
    if (rows.some((booking) => booking.id === linkPrefill.id)) return rows;
    if (
      linkPrefill.type === "CLASSROOM" &&
      linkPrefill.status === "CONFIRMED" &&
      new Date(linkPrefill.endDateTime).getTime() > nowMs
    ) {
      return [linkPrefill, ...rows];
    }
    return rows;
  }, [linkPrefill, mineQuery.data, nowMs]);

  const canAddFacilitiesFocus = Boolean(
    focus &&
      focus.type === "CLASSROOM" &&
      focus.status === "CONFIRMED" &&
      userId &&
      focus.userId === userId &&
      new Date(focus.endDateTime).getTime() > nowMs,
  );

  useEffect(() => {
    const now = new Date(nowMs);
    const facility = facilities.find((item) => item.id === facilitySelection?.rowIds[0]);
    const facilityLead = facilitySelection ? (facility?.leadTimeHours ?? null) : null;
    const classroomStale =
      classroomSelection !== null &&
      (dayBookingClosed || missesLead(date, classroomSelection.startMin, classroomLead, now));
    const facilityStale =
      facilitySelection !== null &&
      (dayBookingClosed || missesLead(date, facilitySelection.startMin, facilityLead, now));
    if (!classroomStale && !facilityStale) return;
    if (classroomStale) setClassroomSelection(null);
    if (facilityStale) setFacilitySelection(null);
    setBookOpen(false);
  }, [
    classroomLead,
    classroomSelection,
    date,
    dayBookingClosed,
    facilities,
    facilitySelection,
    nowMs,
  ]);

  if (!ready || !canAccessBookings(view)) {
    return <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />;
  }

  const closeBookDialogs = () => {
    setBookOpen(false);
  };

  const chooseFacilityMode = (mode: FacilityMode) => {
    setFacilitySelection(null);
    setBookOpen(false);
    setFacilityMode(mode);
    if (mode !== "link") setLinkPrefill(null);
  };

  const openAddFacilities = (booking: BookingRecord) => {
    setFocus(null);
    setCancelTarget(null);
    setCancelReason("");
    setClassroomSelection(null);
    setFacilitySelection(null);
    setBookOpen(false);
    setLinkPrefill(booking);
    setSection("booking");
    setTab("facilities");
    setFacilityMode("link");
  };

  const openBooking = (id: string, rows: BookingRecord[]) => {
    setFocus(rows.find((row) => row.id === id) ?? null);
    setCancelTarget(null);
    setCancelReason("");
  };

  const confirmCancel = async () => {
    if (!cancelTarget || !userId || cancelReason.trim().length < 3) return;
    try {
      await cancel.mutateAsync({
        id: cancelTarget.id,
        payload: {
          actorUserId: userId,
          actorRole: view,
          cancelledReason: cancelReason.trim(),
        },
      });
      setCancelTarget(null);
      setFocus(null);
      setCancelReason("");
    } catch (error) {
      if (!(error instanceof ApiError) && !(error instanceof Error)) return;
    }
  };

  const canCancelFocus = Boolean(
    focus &&
      focus.status === "CONFIRMED" &&
      new Date(focus.endDateTime).getTime() > Date.now() &&
      (canOps || focus.userId === userId),
  );

  const clearClassrooms = () => {
    setClassroomSelection(null);
    closeBookDialogs();
  };
  const clearFacilities = () => {
    setFacilitySelection(null);
    closeBookDialogs();
  };

  const clearScheduleSelection = () => {
    setClassroomSelection(null);
    setFacilitySelection(null);
    closeBookDialogs();
  };

  const shiftCalendar = (delta: number) => {
    clearScheduleSelection();
    setDate((current) =>
      calendarView === "month" ? addMonthsKey(current, delta) : addDateKey(current, delta),
    );
  };

  const openDayToBook = (day: string) => {
    setDate(day);
    setCalendarView("day");
    clearScheduleSelection();
    if (tab === "facilities") {
      setFacilityMode("separate");
    }
  };

  const handleDownloadClassroomPdf = async () => {
    setExportingClassroomPdf(true);
    try {
      const rows =
        !showMonth && classroomDay.data
          ? classroomDay.data
          : await fetchBookingsOnDate(date, "CLASSROOM");
      const filtered = userFilter
        ? rows.filter(
            (b) =>
              b.userId === userFilter ||
              (b.bookedFor ?? []).some((entry) => entry.user.id === userFilter),
          )
        : rows;
      const filterLabel = userFilter
        ? userOptions.find((u) => u.id === userFilter)?.name ?? null
        : null;
      await downloadClassroomBookingsPdf({
        date,
        bookings: filtered,
        logoUrl: settingsQuery.data?.campusLogoUrl,
        userFilterLabel: filterLabel,
      });
      toast.success("Classroom bookings PDF downloaded");
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Could not generate classroom bookings PDF",
      );
    } finally {
      setExportingClassroomPdf(false);
    }
  };

  const openFacilityPdfModal = () => {
    setFacilityPdfFrom(date);
    setFacilityPdfTo(date);
    setFacilityPdfOpen(true);
  };

  const handleDownloadFacilityPdf = async () => {
    if (!facilityPdfFrom || !facilityPdfTo) {
      toast.error("Select both start and end dates");
      return;
    }
    if (facilityPdfFrom > facilityPdfTo) {
      toast.error("Start date must be on or before end date");
      return;
    }
    setExportingFacilityPdf(true);
    try {
      const rows = await fetchBookingsInRange(facilityPdfFrom, facilityPdfTo, "FACILITY");
      const filtered =
        facilityPdfId === "ALL"
          ? rows
          : rows.filter((b) => b.facilityTypeId === facilityPdfId);
      const facilityLabel =
        facilityPdfId === "ALL"
          ? "All facilities"
          : facilities.find((f) => f.id === facilityPdfId)?.name ?? "Facility";
      await downloadFacilityBookingsPdf({
        from: facilityPdfFrom,
        to: facilityPdfTo,
        facilityLabel,
        bookings: filtered,
        logoUrl: settingsQuery.data?.campusLogoUrl,
      });
      toast.success("Facility bookings PDF downloaded");
      setFacilityPdfOpen(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Could not generate facility bookings PDF",
      );
    } finally {
      setExportingFacilityPdf(false);
    }
  };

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
          value={activeSection}
          onValueChange={(value) => {
            setSection(value);
            chooseFacilityMode("choose");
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
            {isAdmin && (
              <TabsTrigger
                value="all"
                className="rounded-none border-b-2 border-transparent px-0 pb-2 text-sm font-bold text-slate-500 shadow-none data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-slate-900 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-slate-100"
              >
                All Bookings
              </TabsTrigger>
            )}
          </TabsList>
          <TabsContent value="booking" className="mt-4 flex flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={calendarView === "month" ? "Previous month" : "Previous day"}
              onClick={() => shiftCalendar(-1)}
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {calendarView === "month" ? formatMonthHeading(date) : formatDateHeading(date)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {calendarView === "month"
                  ? "Confirmed bookings · Asia/Colombo"
                  : "8:00 AM – 6:00 PM, Asia/Colombo"}
              </p>
            </div>
            <button
              type="button"
              aria-label={calendarView === "month" ? "Next month" : "Next day"}
              onClick={() => shiftCalendar(1)}
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDate(colomboDateKey());
                clearScheduleSelection();
              }}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium dark:border-slate-600"
            >
              Today
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200/80 bg-slate-50 p-0.5 dark:border-slate-600 dark:bg-slate-950/60">
              {(
                [
                  { id: "day" as const, label: "Day", Icon: CalendarDays },
                  { id: "month" as const, label: "Month", Icon: CalendarRange },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setCalendarView(id);
                    clearScheduleSelection();
                  }}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
                    calendarView === id
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
            <input
              type="date"
              value={date}
              onChange={(event) => {
                if (!event.target.value) return;
                setDate(event.target.value);
                clearScheduleSelection();
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-950"
            />
          </div>
        </div>

        {canOps && (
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
            chooseFacilityMode("choose");
          }}
          className="mt-4 flex flex-col"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="classrooms">Classrooms</TabsTrigger>
              <TabsTrigger value="facilities">Facilities</TabsTrigger>
            </TabsList>
            <div className="flex flex-wrap items-center gap-2">
              {tab === "classrooms" ? (
                <button
                  type="button"
                  disabled={exportingClassroomPdf}
                  onClick={() => void handleDownloadClassroomPdf()}
                  className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                >
                  <Download className="size-3.5" />
                  {exportingClassroomPdf ? "Preparing PDF…" : "Download PDF"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openFacilityPdfModal}
                  className="btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Download className="size-3.5" />
                  Download Facility PDF
                </button>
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
          </div>

          <TabsContent value="classrooms" className="mt-3 flex flex-col">
            {showMonth ? (
              <div className="mt-3">
                <BookingMonthCalendar
                  monthDate={date}
                  bookings={classroomMonth.data ?? []}
                  loading={classroomMonth.isLoading}
                  error={classroomMonth.isError}
                  userFilter={userFilter}
                  leadHoursList={[classroomLead]}
                  managedHolidays={managedHolidays}
                  now={nowMs}
                  onRetry={() => {
                    void classroomMonth.refetch();
                  }}
                  onOpenDay={openDayToBook}
                  onOpenBooking={(booking) => {
                    setFocus(booking);
                    setCancelTarget(null);
                    setCancelReason("");
                  }}
                />
              </div>
            ) : (
              <>
                <SelectionSummary
                  className="mt-3"
                  selection={classroomSelection}
                  bookDisabled={dayBookingClosed}
                  notice={
                    dayBookingClosed
                      ? "Campus holiday — new bookings are closed for this day."
                      : null
                  }
                  onBook={() => setBookOpen(true)}
                  onClear={clearClassrooms}
                />
                <div className="mt-3">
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
                      className="h-[38rem]"
                      date={date}
                      now={nowMs}
                      bookingClosed={dayBookingClosed}
                      rows={roomsByBuilding(classrooms.filter((room) => room.isActive)).map(
                        (room) => classroomRow(room, classroomLead),
                      )}
                      blocks={toBlocks(classroomDay.data ?? [], date, userId, userFilter)}
                      selection={classroomSelection}
                      emptyLabel="No classrooms are set up yet."
                      onSelectRange={(rowId, startMin, endMin) => {
                        if (dayBookingClosed) return;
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
                        if (
                          classroomSelection?.rowIds.length === 1 &&
                          classroomSelection.rowIds[0] === rowId
                        ) {
                          closeBookDialogs();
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
              </>
            )}
          </TabsContent>

          <TabsContent value="facilities" className="mt-3 flex flex-col">
            {showMonth ? (
              <div className="mt-3">
                <BookingMonthCalendar
                  monthDate={date}
                  bookings={facilityMonth.data ?? []}
                  loading={facilityMonth.isLoading}
                  error={facilityMonth.isError}
                  userFilter={userFilter}
                  leadHoursList={facilities
                    .filter((facility) => facility.isActive)
                    .map((facility) => facility.leadTimeHours)}
                  managedHolidays={managedHolidays}
                  now={nowMs}
                  onRetry={() => {
                    void facilityMonth.refetch();
                  }}
                  onOpenDay={openDayToBook}
                  onOpenBooking={(booking) => {
                    setFocus(booking);
                    setCancelTarget(null);
                    setCancelReason("");
                  }}
                />
              </div>
            ) : (
              <>
                {facilityMode === "choose" && (
                  <FacilityModeChoice
                    linkDescription={
                      mineQuery.isLoading
                        ? "Loading your classroom bookings…"
                        : linkableBookings.length > 0
                          ? "Pick one of your upcoming classroom bookings. The facility uses its time."
                          : "You have no upcoming classroom bookings to link to."
                    }
                    linkDisabled={mineQuery.isLoading || linkableBookings.length === 0}
                    onLink={() => chooseFacilityMode("link")}
                    onSeparate={() => chooseFacilityMode("separate")}
                  />
                )}
                {facilityMode === "link" && (
                  <FacilityLinkPanel
                    key={linkPrefill?.id ?? "link"}
                    facilities={facilities}
                    classroomBookings={linkableBookings}
                    loading={mineQuery.isLoading}
                    error={mineQuery.isError}
                    userId={userId}
                    initialPickedId={linkPrefill?.id ?? null}
                    onRetry={() => {
                      void mineQuery.refetch();
                    }}
                    onBack={() => chooseFacilityMode("choose")}
                    onLinked={() => chooseFacilityMode("choose")}
                  />
                )}
                {facilityMode === "separate" && (
                  <>
                    <div className="mt-3 flex justify-start">
                      <button
                        type="button"
                        onClick={() => chooseFacilityMode("choose")}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-600 transition-transform hover:scale-[1.02] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="size-3.5" aria-hidden />
                        Back
                      </button>
                    </div>
                    <SelectionSummary
                      className="mt-3"
                      selection={facilitySelection}
                      bookDisabled={dayBookingClosed}
                      notice={
                        dayBookingClosed
                          ? "Campus holiday — new bookings are closed for this day."
                          : null
                      }
                      onBook={() => setBookOpen(true)}
                      onClear={clearFacilities}
                    />
                    <div className="mt-3">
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
                          className="h-[38rem]"
                          date={date}
                          now={nowMs}
                          bookingClosed={dayBookingClosed}
                          rows={facilities.map((facility) =>
                            facilityRow(facility, facilityDay.data ?? [], date),
                          )}
                          blocks={toBlocks(facilityDay.data ?? [], date, userId, userFilter)}
                          selection={facilitySelection}
                          emptyLabel="No facilities are set up yet."
                          onSelectRange={(rowId, startMin, endMin) => {
                            if (dayBookingClosed) return;
                            const lead =
                              facilities.find((item) => item.id === rowId)?.leadTimeHours ?? null;
                            if (missesLead(date, startMin, lead, new Date(nowMs))) return;
                            setFacilitySelection({ startMin, endMin, rowIds: [rowId] });
                          }}
                          onClear={clearFacilities}
                          onToggleRow={(rowId) => {
                            if (facilitySelection?.rowIds.includes(rowId)) {
                              setFacilitySelection(null);
                              closeBookDialogs();
                            }
                          }}
                          onBlockClick={(id) => openBooking(id, facilityDay.data ?? [])}
                        />
                      )}
                    </div>
                  </>
                )}
              </>
            )}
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
              isAdmin={canOps}
              onRetry={() => {
                void mineQuery.refetch();
              }}
            />
          </TabsContent>
          {isAdmin && (
            <TabsContent value="all" className="mt-4">
              <AllBookings
                actorRole={view}
                userId={userId}
                classrooms={classroomsQuery.data ?? []}
              />
            </TabsContent>
          )}
        </Tabs>
      </section>
    </div>

      <Dialog
        open={facilityPdfOpen}
        onOpenChange={(open) => {
          if (!exportingFacilityPdf) setFacilityPdfOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Download Facility Bookings PDF</DialogTitle>
            <DialogDescription>
              Filter by facility and choose a date range (up to 95 days) to download the report.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Facility
              <select
                value={facilityPdfId}
                onChange={(event) => setFacilityPdfId(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All facilities</option>
                {facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                From date
                <input
                  type="date"
                  value={facilityPdfFrom}
                  onChange={(event) => setFacilityPdfFrom(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                To date
                <input
                  type="date"
                  value={facilityPdfTo}
                  onChange={(event) => setFacilityPdfTo(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setFacilityPdfFrom(date);
                  setFacilityPdfTo(date);
                }}
                className="btn-outline h-8 cursor-pointer rounded-lg px-2.5 text-xs"
              >
                Selected day
              </button>
              <button
                type="button"
                onClick={() => {
                  setFacilityPdfFrom(monthStartKey(date));
                  setFacilityPdfTo(monthEndKey(date));
                }}
                className="btn-outline h-8 cursor-pointer rounded-lg px-2.5 text-xs"
              >
                Full month
              </button>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              disabled={exportingFacilityPdf}
              onClick={() => setFacilityPdfOpen(false)}
              className="btn-outline h-10 w-full cursor-pointer rounded-lg px-4 text-sm sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={exportingFacilityPdf}
              onClick={() => void handleDownloadFacilityPdf()}
              className="btn-primary inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium sm:w-auto disabled:opacity-50"
            >
              <Download className="size-4" />
              {exportingFacilityPdf ? "Preparing PDF…" : "Download PDF"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BookingDetailDialog
        booking={cancelTarget ? null : focus}
        canCancel={canCancelFocus}
        canAddFacilities={canAddFacilitiesFocus}
        onClose={() => {
          if (!cancel.isPending) setFocus(null);
        }}
        onCancel={(booking) => {
          setCancelTarget(booking);
          setCancelReason("");
        }}
        onAddFacilities={openAddFacilities}
      />
      <CancelBookingDialog
        booking={cancelTarget}
        pending={cancel.isPending}
        reason={cancelReason}
        onReason={setCancelReason}
        onClose={() => {
          if (!cancel.isPending) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
        onConfirm={() => {
          void confirmCancel();
        }}
      />
      <BookingGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
      {tab === "classrooms" && classroomSelection && classroomSelection.rowIds.length > 0 && (
        <ClassroomBookingDialog
          open={bookOpen}
          date={date}
          selection={classroomSelection}
          rooms={classrooms}
          dayBookings={classroomDay.data ?? []}
          classroomLeadHours={classroomLeadHours}
          classroomLeadReady={settingsQuery.isSuccess}
          userId={userId}
          currentUser={actor.user ?? null}
          actorRole={view}
          canBookAcrossDepartments={canOps}
          onClose={closeBookDialogs}
          onClear={clearClassrooms}
          onRoomsChange={(rowIds) => {
            setClassroomSelection((current) =>
              current ? { ...current, rowIds } : current,
            );
          }}
        />
      )}
      {tab === "facilities" &&
        facilityMode === "separate" &&
        facilitySelection &&
        facilitySelection.rowIds.length > 0 && (
          <FacilityBookingDialog
            open={bookOpen}
            date={date}
            selection={facilitySelection}
            facilities={facilities}
            dayBookings={facilityDay.data ?? []}
            userId={userId}
            onClose={closeBookDialogs}
            onClear={clearFacilities}
          />
        )}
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
    text: "For a classroom, choose a reason and department, who it is for, and how many seats. Seats above the fixed seats show as extra seats needed.",
  },
  {
    icon: Link2,
    text: "On Facilities, first choose Link to existing classroom booking (no time needed, the facility uses that booking's time) or Book separately (then pick a time on the schedule).",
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
