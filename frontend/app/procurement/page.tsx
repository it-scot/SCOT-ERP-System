import type { Metadata } from "next";
import { Suspense } from "react";
import { ProcurementWorkspace } from "@/components/erp/assets/ProcurementWorkspace";

export const metadata: Metadata = {
  title: "Procurement",
  description: "DI purchase requests, Finance view, and redirects into Approvals for COO / Admin.",
};

export default function ProcurementPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}
    >
      <ProcurementWorkspace />
    </Suspense>
  );
}
