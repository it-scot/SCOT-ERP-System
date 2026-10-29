import type { Metadata } from "next";
import { AttendanceWorkspace } from "@/components/erp/attendance/AttendanceWorkspace";

export const metadata: Metadata = {
  title: "Attendance",
  description: "View monthly attendance, overtime, leave balances, and campus leave policy.",
};

export default function AttendancePage() {
  return <AttendanceWorkspace />;
}
