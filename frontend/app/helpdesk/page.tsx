import type { Metadata } from "next";
import { Suspense } from "react";
import { Helpdesk } from "@/components/erp/Helpdesk";

export const metadata: Metadata = {
  title: "IT Helpdesk",
  description: "Track and raise IT support tickets for SCOT Campus.",
};

export default function HelpdeskPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <Helpdesk />
    </Suspense>
  );
}
