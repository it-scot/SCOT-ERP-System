import type { Metadata } from "next";
import { Suspense } from "react";
import { EmployeeLibraryWorkspace } from "@/components/erp/library/EmployeeLibraryWorkspace";

export const metadata: Metadata = {
  title: "Library · SCOT Campus UMS",
  description: "Browse SCOT Campus library books, send borrow requests, and track your borrowed books.",
};

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-muted" />}>
      <EmployeeLibraryWorkspace />
    </Suspense>
  );
}
