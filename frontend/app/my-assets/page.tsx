import type { Metadata } from "next";
import { Suspense } from "react";
import { MyAssetsWorkspace } from "@/components/erp/assets/MyAssetsWorkspace";

export const metadata: Metadata = {
  title: "My Assets",
  description: "IT and Non-IT assets currently assigned to you.",
};

export default function MyAssetsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <MyAssetsWorkspace />
    </Suspense>
  );
}
