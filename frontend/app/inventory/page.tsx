import type { Metadata } from "next";
import { Suspense } from "react";
import { AssetsWorkspace } from "@/components/erp/assets/AssetsWorkspace";

export const metadata: Metadata = {
  title: "Non-IT Assets",
  description: "Admin & Logistics register for campus furniture, facilities, and procurement handling.",
};

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <AssetsWorkspace scope="NON_IT" />
    </Suspense>
  );
}
