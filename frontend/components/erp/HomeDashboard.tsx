"use client";

import { Dashboard } from "@/components/erp/Dashboard";
import { AdminOverview } from "@/components/erp/overview/AdminOverview";
import { DiOverview } from "@/components/erp/overview/DiOverview";
import { HrOverview } from "@/components/erp/overview/HrOverview";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { isStaffDashboard } from "@/lib/dashboard-view";

export function HomeDashboard() {
  const { view } = useDashboardView();
  // COO is also an employee — reuse the same Overview sections as Employee / HOD.
  if (isStaffDashboard(view) || view === "COO") return <Dashboard />;
  if (view === "DI") return <DiOverview />;
  if (view === "ADMIN_LOGISTICS") return <AdminOverview />;
  return <HrOverview />;
}
