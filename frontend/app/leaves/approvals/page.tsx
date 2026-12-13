import type { Metadata } from "next";
import { Suspense } from "react";
import { LeaveApprovalsWorkspace } from "@/components/erp/leave/LeaveApprovalsWorkspace";

export const metadata: Metadata = {
  title: "Leave",
  description: "Supervisor leave approvals and the HR leave register.",
};

export default function LeaveApprovalsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <LeaveApprovalsWorkspace />
    </Suspense>
  );
}
