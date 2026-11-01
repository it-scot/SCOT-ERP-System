"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { AssetReportsPanel } from "@/components/erp/assets/AssetReportsPanel";
import { DiReportsWorkspace } from "@/components/erp/di/DiReportsWorkspace";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { cn } from "@/lib/utils";

export function ReportsWorkspace() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const [tab, setTab] = useState<"department" | "assets">("assets");

  useEffect(() => {
    if (!ready) return;
    if (view !== "DI" && view !== "ADMIN_LOGISTICS") router.replace("/");
  }, [ready, router, view]);

  if (!ready || (view !== "DI" && view !== "ADMIN_LOGISTICS")) return null;

  if (view === "ADMIN_LOGISTICS") {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow="Admin & Logistics" title="Reports">
          <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            Non-IT register, current assignments, and campus procurement. Download a navy/gold PDF of the filtered table.
          </p>
        </PageHeader>
        <AssetReportsPanel scope="NON_IT" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="Digital Infrastructure" title="Reports">
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          Department ticket/work-log reports, plus IT asset, assignment, repair, and procurement PDFs.
        </p>
      </PageHeader>
      <div className="mb-5 flex flex-wrap gap-1 rounded-xl bg-muted p-1">
        {(
          [
            { id: "assets", label: "IT Assets" },
            { id: "department", label: "Department" },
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
      {tab === "assets" ? <AssetReportsPanel scope="IT" /> : <DiReportsWorkspace embedded />}
    </div>
  );
}
