import type { Metadata } from "next";
import { HolidaysWorkspace } from "@/components/erp/holidays/HolidaysWorkspace";

export const metadata: Metadata = {
  title: "Holiday Management",
  description: "HR and DI campus holidays for Bookings calendar.",
};

export default function HolidaysPage() {
  return <HolidaysWorkspace />;
}
