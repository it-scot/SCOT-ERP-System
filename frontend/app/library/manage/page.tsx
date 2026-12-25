import type { Metadata } from "next";
import { Suspense } from "react";
import { ManageLibraryWorkspace } from "@/components/erp/library/ManageLibraryWorkspace";

export const metadata: Metadata = {
  title: "Manage Library · SCOT Campus UMS",
  description: "Librarian console for book management, borrow/return handovers, and Excel transaction records.",
};

export default function ManageLibraryPage() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-muted" />}>
      <ManageLibraryWorkspace />
    </Suspense>
  );
}
