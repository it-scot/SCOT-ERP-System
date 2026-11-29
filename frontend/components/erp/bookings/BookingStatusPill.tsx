import type { BookingDisplayStatus } from "@/lib/bookings";

const STATUS_STYLES: Record<BookingDisplayStatus, string> = {
  Confirmed:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  Completed:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300",
  Cancelled:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
};

export function BookingStatusPill({ status }: { status: BookingDisplayStatus }) {
  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}
