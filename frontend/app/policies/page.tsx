import type { Metadata } from "next";
import { Suspense } from "react";
import { PoliciesWorkspace } from "@/components/erp/policies/PoliciesWorkspace";

export const metadata: Metadata = {
  title: "Policies",
  description: "Campus policy documents, approvals, and version history.",
};

export default function PoliciesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto h-64 max-w-7xl animate-pulse rounded-2xl bg-muted" />
      }
    >
      <PoliciesWorkspace />
    </Suspense>
  );
}
