import type { Metadata } from "next";
import { Suspense } from "react";
import { ApprovalsWorkspace } from "@/components/erp/approvals/ApprovalsWorkspace";

export const metadata: Metadata = {
  title: "Approvals",
  description: "Policy and procurement approvals for COO and Admin & Logistics.",
};

export default function ApprovalsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />
      }
    >
      <ApprovalsWorkspace />
    </Suspense>
  );
}
