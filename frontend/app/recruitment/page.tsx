import type { Metadata } from "next";
import { Suspense } from "react";
import { RecruitmentWorkspace } from "@/components/erp/onboarding/RecruitmentWorkspace";

export const metadata: Metadata = {
  title: "Onboarding/Offboarding",
  description: "HR onboarding links, document review, and employee enrollment.",
};

export default function RecruitmentPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
      <RecruitmentWorkspace />
    </Suspense>
  );
}
