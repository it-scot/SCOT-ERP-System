import type { Metadata } from "next";
import { ClassroomsWorkspace } from "@/components/erp/classrooms/ClassroomsWorkspace";

export const metadata: Metadata = {
  title: "Classrooms",
  description: "Manage campus classrooms for Bookings.",
};

export default function ClassroomsPage() {
  return <ClassroomsWorkspace />;
}
