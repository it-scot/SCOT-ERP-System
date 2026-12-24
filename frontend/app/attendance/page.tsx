import type { Metadata } from "next";
import { Suspense } from "react";
import { AttendanceWorkspace } from "@/components/erp/attendance/AttendanceWorkspace";

export const metadata: Metadata = {
  title: "Attendance",
  description: "View monthly attendance, overtime, and leave balances.",
};

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceWorkspace />
    </Suspense>
  );
}
