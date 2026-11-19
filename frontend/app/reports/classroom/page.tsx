import type { Metadata } from "next";
import { ClassroomReportsWorkspace } from "@/components/erp/classroom/ClassroomReportsWorkspace";

export const metadata: Metadata = {
  title: "Classroom Reports",
  description: "Campus classroom / room utilization reports with PDF export.",
};

export default function ClassroomReportsPage() {
  return <ClassroomReportsWorkspace />;
}
