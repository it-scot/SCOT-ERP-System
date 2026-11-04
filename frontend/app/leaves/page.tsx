import type { Metadata } from "next";
import { Suspense } from "react";
import { LeaveWorkspace } from "@/components/erp/leave/LeaveWorkspace";

export const metadata: Metadata = {
  title: "My Leaves",
  description: "View leave requests, approval progress, and balances.",
};

export default function LeavesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <LeaveWorkspace />
    </Suspense>
  );
}
