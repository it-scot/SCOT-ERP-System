"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminDepartmentReports } from "@/components/erp/admin/AdminDepartmentReports";
import { PageHeader } from "@/components/erp/AppShell";
import { AssetReportsPanel } from "@/components/erp/assets/AssetReportsPanel";
import { ClassroomUtilizationReport } from "@/components/erp/classroom/ClassroomUtilizationReport";
import { DiReportsWorkspace } from "@/components/erp/di/DiReportsWorkspace";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { cn } from "@/lib/utils";

type ReportsTab = "department" | "assets" | "classroom";

export function ReportsWorkspace() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const [tab, setTab] = useState<ReportsTab>("department");

  useEffect(() => {
    if (!ready) return;
    if (view !== "DI" && view !== "ADMIN_LOGISTICS") router.replace("/");
  }, [ready, router, view]);

  if (!ready || (view !== "DI" && view !== "ADMIN_LOGISTICS")) return null;

  const isDi = view === "DI";
  const assetLabel = isDi ? "IT Assets" : "Non-IT Assets";

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={isDi ? "Digital Infrastructure" : "Admin & Logistics"}
        title="Reports"
      >
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          {isDi
            ? "Department ticket/work-log analysis, IT asset reports, and classroom utilization."
            : "Department asset/procurement analysis, Non-IT asset reports, and classroom utilization."}
        </p>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-1 rounded-xl bg-muted p-1">
        {(
          [
            { id: "department", label: "Department" },
            { id: "assets", label: assetLabel },
            { id: "classroom", label: "Classroom" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              tab === item.id
                ? "bg-card text-slate-900 shadow-sm dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "assets" ? (
        <AssetReportsPanel scope={isDi ? "IT" : "NON_IT"} />
      ) : tab === "classroom" ? (
        <ClassroomUtilizationReport actorRole={view} showHeader />
      ) : isDi ? (
        <DiReportsWorkspace embedded />
      ) : (
        <AdminDepartmentReports />
      )}
    </div>
  );
}
