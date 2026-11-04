import type { Metadata } from "next";
import { ReportsWorkspace } from "@/components/erp/ReportsWorkspace";

export const metadata: Metadata = {
  title: "Reports",
  description: "Campus department and asset reports with PDF export.",
};

export default function ReportsPage() {
  return <ReportsWorkspace />;
}
