import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicBookings } from "@/components/erp/bookings/PublicBookings";

export const metadata: Metadata = {
  title: "Room bookings",
  description: "Public, read-only schedule of booked classrooms at SCOT Campus.",
};

export default function PublicBookingsPage() {
  return (
    <Suspense fallback={<div className="mx-auto mt-10 h-64 max-w-6xl animate-pulse rounded-2xl bg-muted" />}>
      <PublicBookings />
    </Suspense>
  );
}
