import type { Metadata } from "next";
import { DiReportsWorkspace } from "@/components/erp/di/DiReportsWorkspace";

export const metadata: Metadata = {
  title: "Department reports",
  description: "Digital Infrastructure ticket and work-log reports.",
};

export default function ReportsPage() {
  return <DiReportsWorkspace />;
}
