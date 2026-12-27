"use client";

import { Suspense } from "react";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { MyWorkspaceDashboard } from "@/components/erp/workspace/MyWorkspaceDashboard";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { canAccessEmployeeSelfService } from "@/lib/dashboard-view";

function WorkspacePageContent() {
  const { view } = useDashboardView();
  const { user } = useDashboardActor();

  if (!canAccessEmployeeSelfService(view)) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <h1 className="font-sans text-lg font-bold text-slate-900 dark:text-slate-100">
          My Workspace
        </h1>
        <p className="mt-2 font-sans text-sm text-slate-500 dark:text-slate-400">
          Switch to an Employee, HOD, or COO dashboard view to connect your personal Google Workspace account.
        </p>
      </div>
    );
  }

  return <MyWorkspaceDashboard key={user?.id ?? "none"} />;
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        </div>
      }
    >
      <WorkspacePageContent />
    </Suspense>
  );
}
