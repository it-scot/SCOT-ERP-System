"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CalendarClock,
  DoorOpen,
  FileText,
  Layers,
  Repeat,
  Search,
  StickyNote,
  Users,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ViewDrawerChrome } from "@/components/erp/ViewDrawerChrome";
import { CancelBookingDialog } from "@/components/erp/bookings/MyBookings";
import { DrawerDarkHeader, DrawerMetaRow, DrawerSection } from "@/components/erp/tasks/DrawerMeta";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAllBookings, useCancelBooking } from "@/hooks/use-bookings";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDepartments } from "@/hooks/use-departments";
import { ApiError } from "@/lib/api";
import {
  BOOKING_LIST_STATUS_OPTIONS,
  bookingDisplayStatus,
  bookingReasonText,
  bookingWindowOnDate,
  colomboDateKey,
  extraSeatsNote,
  formatDateHeading,
  formatMinutes,
  type BookingDisplayStatus,
  type BookingListStatus,
  type BookingRecord,
  type ClassroomSummary,
} from "@/lib/bookings";
import type { Role } from "@/lib/users";
import { toast } from "sonner";

const PAGE_SIZES = [10, 20, 50] as const;

type Filters = {
  from: string;
  to: string;
  building: string;
  roomId: string;
  departmentId: string;
  status: "" | BookingListStatus;
  search: string;
};

const EMPTY_FILTERS: Filters = {
  from: "",
  to: "",
  building: "",
  roomId: "",
  departmentId: "",
  status: "",
  search: "",
};

const fieldClass =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300";

const STATUS_STYLES: Record<BookingDisplayStatus, string> = {
  Confirmed:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  Completed:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300",
  Cancelled:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
};

function BookingStatusPill({ status }: { status: BookingDisplayStatus }) {
  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

function roomLabel(booking: BookingRecord) {
  if (booking.type === "CLASSROOM" && booking.classroom) return booking.classroom.name;
  return "—";
}

function buildingLabel(booking: BookingRecord) {
  return booking.type === "CLASSROOM" && booking.classroom ? booking.classroom.location : "";
}

function facilityLabels(booking: BookingRecord) {
  if (booking.type === "FACILITY") {
    const name = booking.facilityType?.name;
    if (!name) return [];
    return [booking.quantity > 1 ? `${name} ×${booking.quantity}` : name];
  }
  return (booking.linkedFacilities ?? [])
    .filter((facility) => facility.status === "CONFIRMED" && facility.facilityType)
    .map((facility) =>
      facility.quantity > 1 ? `${facility.facilityType?.name} ×${facility.quantity}` : (facility.facilityType?.name ?? ""),
    );
}

function dateText(booking: BookingRecord) {
  return formatDateHeading(colomboDateKey(new Date(booking.startDateTime)));
}

function timeText(booking: BookingRecord) {
  const window = bookingWindowOnDate(booking, colomboDateKey(new Date(booking.startDateTime)));
  if (!window) return "—";
  return `${formatMinutes(window.startMin)} – ${formatMinutes(window.endMin)}`;
}

/** Enter or Space on a focused row does what a click does. Ignores keys pressed on the buttons inside the row. */
function openOnKey(event: KeyboardEvent<HTMLElement>, open: () => void) {
  if (event.target !== event.currentTarget) return;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    open();
  }
}

function canCancelBooking(booking: BookingRecord) {
  return bookingDisplayStatus(booking) === "Confirmed";
}

/** Admin & Logistics view of every booking on the campus. */
export function AllBookings({
  actorRole,
  userId,
  classrooms,
}: {
  actorRole: Role;
  userId: string | null;
  classrooms: ClassroomSummary[];
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<number>(PAGE_SIZES[1]);
  const [detail, setDetail] = useState<BookingRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const debouncedSearch = useDebouncedValue(filters.search, 350);
  const departmentsQuery = useDepartments();
  const cancel = useCancelBooking(userId);

  const query = useMemo(
    () => ({
      actorRole,
      from: filters.from || undefined,
      to: filters.to || undefined,
      building: filters.building || undefined,
      roomId: filters.roomId || undefined,
      departmentId: filters.departmentId || undefined,
      status: filters.status || undefined,
      search: debouncedSearch.trim() || undefined,
      sort,
      page,
      limit,
    }),
    [actorRole, filters, debouncedSearch, sort, page, limit],
  );
  const rangeInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);
  const listQuery = useAllBookings(query, !rangeInvalid);
  const data = listQuery.data;

  const buildings = useMemo(
    () => Array.from(new Set(classrooms.map((room) => room.location))).sort((a, b) => a.localeCompare(b)),
    [classrooms],
  );
  const roomOptions = useMemo(
    () =>
      classrooms
        .filter((room) => !filters.building || room.location === filters.building)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [classrooms, filters.building],
  );

  const filtersActive = Object.values(filters).some((value) => value !== "");

  const update = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const reset = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const submitCancel = async () => {
    if (!cancelTarget || cancelReason.trim().length < 3) return;
    if (!userId) {
      toast.error("This dashboard has no active user, so bookings cannot be cancelled from here.");
      return;
    }
    try {
      await cancel.mutateAsync({
        id: cancelTarget.id,
        payload: { actorUserId: userId, actorRole, cancelledReason: cancelReason.trim() },
      });
      toast.success("Booking cancelled");
      if (detail?.id === cancelTarget.id) setDetail(null);
      setCancelTarget(null);
      setCancelReason("");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "The booking could not be cancelled. Please try again.");
    }
  };

  const rows = data?.items ?? [];
  const firstLoad = listQuery.isLoading;
  const refreshing = listQuery.isFetching && !firstLoad;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-3 sm:p-4 dark:border-slate-700/80 dark:bg-slate-900/40">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={`${labelClass} sm:col-span-2`}>
            Search
            <span className="relative mt-1 block">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={filters.search}
                onChange={(event) => update({ search: event.target.value })}
                placeholder="Employee name, room or facility"
                maxLength={100}
                className={`${fieldClass} pl-8`}
              />
            </span>
          </label>
          <label className={labelClass}>
            From
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(event) => update({ from: event.target.value })}
              className={`${fieldClass} mt-1`}
            />
          </label>
          <label className={labelClass}>
            To
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(event) => update({ to: event.target.value })}
              className={`${fieldClass} mt-1`}
            />
          </label>
          <label className={labelClass}>
            Building
            <select
              value={filters.building}
              onChange={(event) => update({ building: event.target.value, roomId: "" })}
              className={`${fieldClass} mt-1`}
            >
              <option value="">All buildings</option>
              {buildings.map((building) => (
                <option key={building} value={building}>
                  {building}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Room
            <select
              value={filters.roomId}
              onChange={(event) => update({ roomId: event.target.value })}
              className={`${fieldClass} mt-1`}
            >
              <option value="">All rooms</option>
              {roomOptions.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Department
            <select
              value={filters.departmentId}
              onChange={(event) => update({ departmentId: event.target.value })}
              className={`${fieldClass} mt-1`}
            >
              <option value="">All departments</option>
              {(departmentsQuery.data ?? []).map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Status
            <select
              value={filters.status}
              onChange={(event) => update({ status: event.target.value as Filters["status"] })}
              className={`${fieldClass} mt-1`}
            >
              <option value="">All statuses</option>
              {BOOKING_LIST_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
            {rangeInvalid
              ? "The start date must not be after the end date."
              : data
                ? `${data.total} ${data.total === 1 ? "booking" : "bookings"}${refreshing ? " · updating…" : ""}`
                : "\u00a0"}
          </p>
          <button
            type="button"
            onClick={reset}
            disabled={!filtersActive}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
          >
            Reset filters
          </button>
        </div>
      </div>

      {firstLoad && !rangeInvalid && (
        <div className="space-y-2" aria-busy="true" aria-label="Loading bookings">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          ))}
        </div>
      )}

      {listQuery.isError && !data && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <span>
            {listQuery.error instanceof ApiError ? listQuery.error.message : "Bookings could not be loaded."}
          </span>
          <button
            type="button"
            onClick={() => {
              void listQuery.refetch();
            }}
            className="cursor-pointer font-medium underline"
          >
            Retry
          </button>
        </div>
      )}

      {!firstLoad && !listQuery.isError && !rangeInvalid && data && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">No bookings found</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {filtersActive ? "Nothing matches these filters." : "Bookings will appear here once they are made."}
          </p>
          {filtersActive && (
            <button
              type="button"
              onClick={reset}
              className="mt-3 h-9 cursor-pointer rounded-lg bg-navy px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] dark:bg-gold dark:text-navy"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {data && rows.length > 0 && !rangeInvalid && (
        <>
          <div className={`hidden rounded-2xl border border-slate-200/80 lg:block dark:border-slate-700/80 ${refreshing ? "opacity-70" : ""}`}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => {
                        setSort((current) => (current === "newest" ? "oldest" : "newest"));
                        setPage(1);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 font-medium"
                      aria-label={`Sort by date, ${sort === "newest" ? "newest first" : "oldest first"}`}
                    >
                      Date
                      {sort === "newest" ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
                    </button>
                  </TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Booked by</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Facilities</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((booking) => {
                  const facilities = facilityLabels(booking);
                  return (
                    <TableRow
                      key={booking.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`View booking: ${roomLabel(booking)} on ${dateText(booking)}`}
                      onClick={() => setDetail(booking)}
                      onKeyDown={(event) => openOnKey(event, () => setDetail(booking))}
                      className="cursor-pointer transition-colors hover:bg-muted/60 dark:hover:bg-muted/40"
                    >
                      <TableCell className="whitespace-nowrap">{dateText(booking)}</TableCell>
                      <TableCell className="whitespace-nowrap">{timeText(booking)}</TableCell>
                      <TableCell>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{roomLabel(booking)}</p>
                        {buildingLabel(booking) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{buildingLabel(booking)}</p>
                        )}
                      </TableCell>
                      <TableCell>{booking.user.fullName}</TableCell>
                      <TableCell>{booking.department?.name ?? "—"}</TableCell>
                      <TableCell className="max-w-[14rem]">{facilities.length ? facilities.join(", ") : "—"}</TableCell>
                      <TableCell>
                        <BookingStatusPill status={bookingDisplayStatus(booking)} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setDetail(booking);
                            }}
                            className="cursor-pointer text-xs font-medium text-steel hover:underline dark:text-gold"
                          >
                            View
                          </button>
                          {canCancelBooking(booking) && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setCancelTarget(booking);
                              }}
                              className="cursor-pointer text-xs font-medium text-rose-700 hover:underline dark:text-rose-300"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <ul className={`space-y-2 lg:hidden ${refreshing ? "opacity-70" : ""}`}>
            <li className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSort((current) => (current === "newest" ? "oldest" : "newest"));
                  setPage(1);
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                Date: {sort === "newest" ? "Newest first" : "Oldest first"}
                {sort === "newest" ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
              </button>
            </li>
            {rows.map((booking) => {
              const facilities = facilityLabels(booking);
              return (
                <li
                  key={booking.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetail(booking)}
                  onKeyDown={(event) => openOnKey(event, () => setDetail(booking))}
                  className="cursor-pointer rounded-xl border border-slate-200/80 bg-white px-3 py-3 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:bg-slate-900/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {roomLabel(booking) !== "—" ? roomLabel(booking) : (booking.facilityType?.name ?? "Facility")}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {dateText(booking)} · {timeText(booking)}
                      </p>
                    </div>
                    <BookingStatusPill status={bookingDisplayStatus(booking)} />
                  </div>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <dt className="text-slate-500">Booked by</dt>
                    <dd>{booking.user.fullName}</dd>
                    <dt className="text-slate-500">Department</dt>
                    <dd>{booking.department?.name ?? "—"}</dd>
                    {booking.type === "CLASSROOM" && (
                      <>
                        <dt className="text-slate-500">Facilities</dt>
                        <dd>{facilities.length ? facilities.join(", ") : "—"}</dd>
                      </>
                    )}
                  </dl>
                  <div className="mt-2 flex items-center gap-4">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setDetail(booking);
                      }}
                      className="cursor-pointer text-xs font-medium text-steel hover:underline dark:text-gold"
                    >
                      View
                    </button>
                    {canCancelBooking(booking) && (
                      <button
                        type="button"
                        onClick={(event) => {
                                event.stopPropagation();
                                setCancelTarget(booking);
                              }}
                        className="cursor-pointer text-xs font-medium text-rose-700 hover:underline dark:text-rose-300"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              Rows
              <select
                value={limit}
                onChange={(event) => {
                  setLimit(Number(event.target.value));
                  setPage(1);
                }}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-950"
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Page {data.page} of {data.totalPages}
              </span>
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      <BookingDetailDrawer
        booking={detail}
        onClose={() => setDetail(null)}
        onCancel={(booking) => setCancelTarget(booking)}
      />

      <CancelBookingDialog
        booking={cancelTarget}
        pending={cancel.isPending}
        onClose={() => {
          if (!cancel.isPending) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
        reason={cancelReason}
        onReason={setCancelReason}
        onConfirm={() => {
          void submitCancel();
        }}
      />
    </div>
  );
}

function BookingDetailDrawer({
  booking,
  onClose,
  onCancel,
}: {
  booking: BookingRecord | null;
  onClose: () => void;
  onCancel: (booking: BookingRecord) => void;
}) {
  const cached = useRef<BookingRecord | null>(booking);
  if (booking) cached.current = booking;
  const display = booking ?? cached.current;
  if (!display || typeof document === "undefined") return null;

  const status = bookingDisplayStatus(display);
  const facilities = facilityLabels(display);
  const reason = bookingReasonText(display);
  const people = (display.bookedFor ?? []).map((entry) => entry.user.fullName).join(", ");
  const extra = extraSeatsNote(display.seatCount, display.classroom?.seats);
  const isClassroom = display.type === "CLASSROOM";
  const title = isClassroom ? (display.classroom?.name ?? "Classroom") : (display.facilityType?.name ?? "Facility");

  const rows: Array<{ icon: LucideIcon; label: string; value: string }> = [
    { icon: CalendarClock, label: "Date", value: dateText(display) },
    { icon: CalendarClock, label: "Time", value: timeText(display) },
    ...(isClassroom
      ? [
          { icon: Building2, label: "Building", value: buildingLabel(display) || "—" },
          { icon: DoorOpen, label: "Room", value: roomLabel(display) },
        ]
      : [{ icon: Wrench, label: "Facility", value: facilities.join(", ") || "—" }]),
    { icon: UserRound, label: "Booked by", value: display.user.fullName },
    { icon: Layers, label: "Department", value: display.department?.name ?? "—" },
    ...(people ? [{ icon: Users, label: "Booked for", value: people }] : []),
    ...(display.seatCount != null ? [{ icon: Users, label: "Seats", value: String(display.seatCount) }] : []),
    ...(reason ? [{ icon: FileText, label: "Reason", value: reason }] : []),
    ...(display.isRecurring
      ? [
          {
            icon: Repeat,
            label: "Repeats",
            value: display.recurrenceRule === "BIWEEKLY" ? "Every two weeks" : "Weekly",
          },
        ]
      : []),
  ];

  // Rendered into document.body: the page cards use backdrop-blur, which would otherwise trap a fixed drawer inside the card.
  return createPortal(
    <ViewDrawerChrome open={Boolean(booking)} onClose={onClose} labelledBy="booking-detail-title" panelClassName="max-w-md sm:max-w-lg">
      <DrawerDarkHeader
        eyebrow={isClassroom ? "Classroom booking" : "Facility booking"}
        title={title}
        subtitle={`${dateText(display)} · ${timeText(display)}`}
        icon={isClassroom ? DoorOpen : Wrench}
        onClose={onClose}
        badges={<BookingStatusPill status={status} />}
      />
      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {extra && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-sans text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {extra}
          </p>
        )}
        <DrawerSection title="Booking" icon={CalendarClock} delay={0.04}>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {rows.map((row) => (
              <DrawerMetaRow key={row.label} icon={row.icon} label={row.label} value={row.value} />
            ))}
          </div>
        </DrawerSection>
        {isClassroom && (
          <DrawerSection title="Facilities" icon={Wrench} delay={0.08}>
            {facilities.length ? (
              <ul className="list-inside list-disc text-sm text-slate-700 dark:text-slate-200">
                {facilities.map((facility) => (
                  <li key={facility}>{facility}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No facilities linked.</p>
            )}
          </DrawerSection>
        )}
        {display.specialNote && (
          <DrawerSection title="Special note" icon={StickyNote} delay={0.12}>
            <p className="text-sm text-slate-700 dark:text-slate-200">{display.specialNote}</p>
          </DrawerSection>
        )}
        {status === "Cancelled" && (
          <DrawerSection title="Cancellation" icon={StickyNote} delay={0.12}>
            <p className="text-sm text-rose-700 dark:text-rose-300">
              {display.cancelledReason || "No reason was recorded."}
            </p>
          </DrawerSection>
        )}
      </div>
      {canCancelBooking(display) && (
        <div className="border-t border-slate-200/80 px-4 py-3 sm:px-5 dark:border-border">
          <button
            type="button"
            onClick={() => onCancel(display)}
            className="h-9 w-full cursor-pointer rounded-lg bg-rose-700 px-4 text-sm font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto"
          >
            Cancel booking
          </button>
        </div>
      )}
    </ViewDrawerChrome>,
    document.body,
  );
}
