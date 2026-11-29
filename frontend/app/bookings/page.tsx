import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingsWorkspace } from "@/components/erp/bookings/BookingsWorkspace";

export const metadata: Metadata = {
  title: "Bookings",
  description: "Book campus classrooms and facilities.",
};

export default function BookingsPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />}>
      <BookingsWorkspace />
    </Suspense>
  );
}
