import type { Metadata } from "next";
import { Suspense } from "react";
import { AssetsWorkspace } from "@/components/erp/assets/AssetsWorkspace";

export const metadata: Metadata = {
  title: "IT Assets",
  description: "Digital Infrastructure register for campus IT assets, assignments, repairs, and procurement.",
};

export default function AssetsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <AssetsWorkspace scope="IT" />
    </Suspense>
  );
}
