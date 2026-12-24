"use client";

import Image from "next/image";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowUp, Building2, LayoutGrid, List, Moon, Sun } from "lucide-react";
import { BookingStatusPill } from "@/components/erp/bookings/BookingStatusPill";
import { useTheme } from "@/components/erp/ThemeProvider";
import { usePublicBookings } from "@/hooks/use-bookings";
import { ApiError } from "@/lib/api";
import {
  PUBLIC_STATUS_OPTIONS,
  bookingWindowOnDate,
  colomboDateKey,
  formatDateHeading,
  formatMinutes,
  type BookingDisplayStatus,
  type PublicBooking,
  type PublicBookingsFilter,
} from "@/lib/bookings";

const fieldClass =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300";

const DISPLAY_STATUS: Record<PublicBooking["status"], BookingDisplayStatus> = {
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

function timeText(booking: PublicBooking, date: string) {
  const window = bookingWindowOnDate(booking, date);
  if (!window) return "—";
  return `${formatMinutes(window.startMin)} – ${formatMinutes(window.endMin)}`;
}

function needText(booking: PublicBooking) {
  if (booking.facilities.length === 0) return "—";
  return booking.facilities
    .map((facility) => (facility.quantity > 1 ? `${facility.name} ×${facility.quantity}` : facility.name))
    .join(", ");
}

function bookForText(booking: PublicBooking) {
  return booking.bookFor.length ? booking.bookFor.join(", ") : "—";
}

type ViewMode = "table" | "cards";

const VIEW_KEY = "scot-public-bookings-view";
const VIEW_EVENT = "scot-public-bookings-view-change";

function subscribeView(callback: () => void) {
  window.addEventListener(VIEW_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(VIEW_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readView(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "cards" ? "cards" : "table";
  } catch {
    return "table";
  }
}

function writeView(mode: ViewMode) {
  try {
    window.localStorage.setItem(VIEW_KEY, mode);
  } catch {
    // Storage can be blocked (private mode). The choice then lasts until the page closes.
  }
  window.dispatchEvent(new Event(VIEW_EVENT));
}

type Group = { building: string; rows: PublicBooking[] };

/** Public, read-only schedule of booked classrooms. No sign-in, no people, no actions. */
export function PublicBookings() {
  const { toggle } = useTheme();
  const today = colomboDateKey();
  const [date, setDate] = useState(today);
  const [building, setBuilding] = useState("");
  const [status, setStatus] = useState<PublicBookingsFilter>("CONFIRMED");
  const [sort, setSort] = useState<"asc" | "desc">("asc");
  // Table is the default everywhere (it scrolls sideways on small screens). Cards only when chosen.
  const view = useSyncExternalStore(subscribeView, readView, () => "table" as ViewMode);

  const listQuery = usePublicBookings({ date: date || today, building: building || undefined, status });
  const data = listQuery.data;

  const groups = useMemo<Group[]>(() => {
    const items = [...(data?.items ?? [])].sort((a, b) => {
      const diff = new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime();
      return sort === "asc" ? diff : -diff;
    });
    const byBuilding = new Map<string, PublicBooking[]>();
    for (const item of items) {
      const key = item.building || "Other";
      byBuilding.set(key, [...(byBuilding.get(key) ?? []), item]);
    }
    return Array.from(byBuilding, ([name, rows]) => ({ building: name, rows })).sort((a, b) =>
      a.building.localeCompare(b.building),
    );
  }, [data?.items, sort]);

  const isDefault = date === today && building === "" && status === "CONFIRMED";
  const reset = () => {
    setDate(today);
    setBuilding("");
    setStatus("CONFIRMED");
  };
  const toggleSort = () => setSort((current) => (current === "asc" ? "desc" : "asc"));
  const shownDate = date || today;
  const total = data?.items.length ?? 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 sm:px-6">
        <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-border/60">
          <Image src="/logo.jpg" alt="SCOT Campus" width={36} height={36} className="size-9 object-contain p-0.5" priority />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">SCOT Campus</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Room bookings</p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label="Toggle theme"
          className="relative ml-auto flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border bg-muted px-1"
        >
          <span className="grid size-6 place-items-center rounded-full bg-card shadow-sm transition-[margin] duration-300 dark:ml-auto">
            <Sun className="size-3.5 text-pending dark:hidden" />
            <Moon className="hidden size-3.5 dark:block" />
          </span>
        </button>
      </header>

      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        <div className="mb-6">
          <p className="text-xs font-medium tracking-wider text-steel uppercase dark:text-primary">Campus operations</p>
          <h1 className="mt-1 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Booked classrooms
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Which rooms are booked, by whom, and what extra facilities each one needs. Times are Asia/Colombo.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/75">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={labelClass}>
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={`${fieldClass} mt-1`}
              />
            </label>
            <label className={labelClass}>
              Building
              <select value={building} onChange={(event) => setBuilding(event.target.value)} className={`${fieldClass} mt-1`}>
                <option value="">All buildings</option>
                {(data?.buildings ?? []).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Status
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as PublicBookingsFilter)}
                className={`${fieldClass} mt-1`}
              >
                {PUBLIC_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={reset}
                disabled={isDefault}
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
              >
                Today &amp; defaults
              </button>
            </div>
          </div>

          {(data?.holidays ?? []).length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="font-semibold">Campus Holiday:</span>
              <span>
                {(data?.holidays ?? [])
                  .map((h) =>
                    h.disableBooking ? `${h.name} (Bookings closed)` : h.name,
                  )
                  .join(" · ")}
              </span>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {formatDateHeading(shownDate)}
            </h2>
            <div className="flex items-center gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
                {data ? `${total} ${total === 1 ? "booking" : "bookings"}` : "\u00a0"}
                {listQuery.isFetching && data ? " · updating…" : ""}
              </p>
              <div
                role="group"
                aria-label="View"
                className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium dark:border-slate-600"
              >
                {(
                  [
                    { mode: "table", label: "Table", Icon: List },
                    { mode: "cards", label: "Cards", Icon: LayoutGrid },
                  ] as const
                ).map(({ mode, label, Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={view === mode}
                    onClick={() => writeView(mode)}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 transition-colors ${
                      view === mode
                        ? "bg-navy text-white dark:bg-gold dark:text-navy"
                        : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="size-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {listQuery.isLoading && (
            <div className="mt-4 space-y-2" aria-busy="true" aria-label="Loading bookings">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
              ))}
            </div>
          )}

          {listQuery.isError && !data && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              <span>
                {listQuery.error instanceof ApiError ? listQuery.error.message : "The schedule could not be loaded."}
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

          {data && total === 0 && (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">No bookings found</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Nothing matches this date, building and status.
              </p>
              {!isDefault && (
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

          {data && total > 0 && (
            <>
              {view === "table" ? (
                <div
                  className={`mt-4 overflow-hidden rounded-2xl border border-slate-400 dark:border-slate-500 ${
                    listQuery.isFetching ? "opacity-70" : ""
                  }`}
                >
                  <div className="custom-scrollbar overflow-x-auto">
                    <table className="w-full min-w-[60rem] caption-bottom text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        <tr className="border-b border-slate-400 dark:border-slate-500">
                          <th className="px-4 py-3 font-semibold">
                            <button
                              type="button"
                              onClick={toggleSort}
                              className="inline-flex cursor-pointer items-center gap-1 font-semibold"
                              aria-label={`Sort by time, ${sort === "asc" ? "earliest first" : "latest first"}`}
                            >
                              Time
                              {sort === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                            </button>
                          </th>
                          <th className="px-4 py-3 font-semibold">Room</th>
                          <th className="px-4 py-3 font-semibold">Department</th>
                          <th className="px-4 py-3 font-semibold">Book for</th>
                          <th className="px-4 py-3 font-semibold">Reason</th>
                          <th className="px-4 py-3 font-semibold">Seats</th>
                          <th className="px-4 py-3 font-semibold">Need</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      {groups.map((group) => (
                        <tbody key={group.building} className="border-t-4 border-slate-100 first:border-t-0 dark:border-slate-950">
                          <tr className="border-y-2 border-slate-400 bg-slate-300 dark:border-slate-500 dark:bg-slate-700">
                            <th
                              colSpan={8}
                              scope="colgroup"
                              className="border-l-[6px] border-l-gold px-4 py-3 text-left"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-950 dark:text-white">
                                  <Building2 className="size-4 text-navy dark:text-gold" />
                                  {group.building}
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                    · {group.rows.length} {group.rows.length === 1 ? "booking" : "bookings"}
                                  </span>
                                </span>
                                {/* sticky: stays at the visible right edge while the wide table scrolls sideways */}
                                <span className="sticky right-4 rounded-md bg-slate-300 pl-3 text-xs font-bold whitespace-nowrap text-slate-900 dark:bg-slate-700 dark:text-white">
                                  {formatDateHeading(shownDate)}
                                </span>
                              </div>
                            </th>
                          </tr>
                          {group.rows.map((row, index) => (
                            <tr
                              key={`${row.startDateTime}-${row.room}-${index}`}
                              className={`border-b border-slate-300 text-slate-800 transition-colors last:border-0 hover:bg-blue-100/70 dark:border-slate-600/60 dark:text-slate-100 dark:hover:bg-slate-700/60 ${
                                index % 2 === 1 ? "bg-slate-100 dark:bg-slate-800/50" : "bg-white dark:bg-transparent"
                              }`}
                            >
                              <td className="px-4 py-3 whitespace-nowrap">{timeText(row, shownDate)}</td>
                              <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.room}</td>
                              <td className="max-w-[10rem] px-4 py-3">{row.department ?? "—"}</td>
                              <td className="min-w-[10rem] max-w-[16rem] px-4 py-3">{bookForText(row)}</td>
                              <td className="max-w-[12rem] px-4 py-3">{row.reason ?? "—"}</td>
                              <td className="px-4 py-3 whitespace-nowrap">{row.seats ?? "—"}</td>
                              <td className="max-w-[12rem] px-4 py-3">{needText(row)}</td>
                              <td className="px-4 py-3">
                                <BookingStatusPill status={DISPLAY_STATUS[row.status]} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      ))}
                    </table>
                  </div>
                </div>
              ) : (
                <div className={`mt-4 space-y-4 ${listQuery.isFetching ? "opacity-70" : ""}`}>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={toggleSort}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"
                    >
                      Time: {sort === "asc" ? "Earliest first" : "Latest first"}
                      {sort === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                    </button>
                  </div>
                  {groups.map((group) => (
                    <div key={group.building}>
                      <h3 className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-slate-400 border-l-[6px] border-l-gold bg-slate-300 px-3 py-2.5 dark:border-slate-500 dark:border-l-gold dark:bg-slate-700">
                        <span className="inline-flex min-w-0 items-center gap-2 text-sm font-extrabold text-slate-950 dark:text-white">
                          <Building2 className="size-4 shrink-0 text-navy dark:text-gold" />
                          <span className="truncate">{group.building}</span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">· {group.rows.length}</span>
                        </span>
                        <span className="text-xs font-bold whitespace-nowrap text-slate-900 dark:text-white">
                          {formatDateHeading(shownDate)}
                        </span>
                      </h3>
                      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {group.rows.map((row, index) => (
                          <li
                            key={`${row.startDateTime}-${row.room}-${index}`}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{row.room}</p>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                  {timeText(row, shownDate)}
                                </p>
                              </div>
                              <BookingStatusPill status={DISPLAY_STATUS[row.status]} />
                            </div>
                            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                              <dt className="text-slate-500 dark:text-slate-400">Department</dt>
                              <dd>{row.department ?? "—"}</dd>
                              <dt className="text-slate-500 dark:text-slate-400">Book for</dt>
                              <dd>{bookForText(row)}</dd>
                              <dt className="text-slate-500 dark:text-slate-400">Reason</dt>
                              <dd>{row.reason ?? "—"}</dd>
                              <dt className="text-slate-500 dark:text-slate-400">Seats</dt>
                              <dd>{row.seats ?? "—"}</dd>
                              <dt className="text-slate-500 dark:text-slate-400">Need</dt>
                              <dd>{needText(row)}</dd>
                            </dl>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
