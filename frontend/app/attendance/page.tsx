import type { Metadata } from "next";
import { Suspense } from "react";
import { AttendanceWorkspace } from "@/components/erp/attendance/AttendanceWorkspace";

export const metadata: Metadata = {
  title: "Attendance",
  description: "View monthly attendance, overtime, leave balances, and campus leave policy.",
};

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceWorkspace />
    </Suspense>
  );
}
