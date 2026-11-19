"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/erp/AppShell";
import { ClassroomUtilizationReport } from "@/components/erp/classroom/ClassroomUtilizationReport";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { canViewClassroomUtilization } from "@/lib/classroom";

/** HR (and other allowed roles) dedicated Classroom Reports page. */
export function ClassroomReportsWorkspace() {
  const router = useRouter();
  const { view, ready } = useDashboardView();

  useEffect(() => {
    if (!ready) return;
    if (view === "DI" || view === "ADMIN_LOGISTICS") {
      router.replace("/reports");
      return;
    }
    if (!canViewClassroomUtilization(view)) {
      router.replace("/");
    }
  }, [ready, router, view]);

  if (!ready || (view !== "HR" && view !== "COO")) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow={view === "COO" ? "COO" : "HR"}
        title="Classroom Reports"
      >
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          Room utilization across campus — booked hours vs available capacity,
          department share, and peak hours.
        </p>
      </PageHeader>
      <ClassroomUtilizationReport actorRole={view} />
    </div>
  );
}
