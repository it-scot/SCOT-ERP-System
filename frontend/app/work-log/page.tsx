import type { Metadata } from "next";
import { WorkLogWorkspace } from "@/components/erp/di/WorkLogWorkspace";

export const metadata: Metadata = {
  title: "Work log",
  description: "Optional daily work records for Digital Infrastructure staff.",
};

export default function WorkLogPage() {
  return <WorkLogWorkspace />;
}
