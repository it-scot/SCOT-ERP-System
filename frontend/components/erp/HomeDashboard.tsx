"use client";

import { Building2, Shield, Users } from "lucide-react";
import Link from "next/link";
import { Dashboard } from "@/components/erp/Dashboard";
import { PageHeader } from "@/components/erp/AppShell";
import { AdminOverview } from "@/components/erp/overview/AdminOverview";
import { DiOverview } from "@/components/erp/overview/DiOverview";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import { useHrPendingLeaves } from "@/hooks/use-leave";
import { isStaffDashboard } from "@/lib/dashboard-view";

export function HomeDashboard() {
  const { view } = useDashboardView();
  if (isStaffDashboard(view)) return <Dashboard />;
  if (view === "DI") return <DiOverview />;
  if (view === "ADMIN_LOGISTICS") return <AdminOverview />;
  if (view === "COO") return <CooDashboard />;
  return <HrDashboard />;
}

function CooDashboard() {
  const actor = useDashboardActor();
  const { workspace } = actor;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow={workspace.eyebrow} title={workspace.headerTitle} />
      <p className="mb-6 font-sans text-sm text-slate-500 dark:text-slate-400">
        Review pending campus policies, approve procurement after DI verify, and keep department
        heads aligned.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/policies"
          className="btn-primary inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Policy Approvals
        </Link>
        <Link
          href="/procurement"
          className="btn-outline inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium cursor-pointer"
        >
          Procurement
        </Link>
        <Link
          href="/staff"
          className="btn-outline inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium cursor-pointer"
        >
          Staff Directory
        </Link>
        <Link
          href="/helpdesk"
          className="btn-outline inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium cursor-pointer"
        >
          Helpdesk
        </Link>
      </div>
    </div>
  );
}

function HrDashboard() {
  const actor = useDashboardActor();
  const { workspace } = actor;
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const hrLeaves = useHrPendingLeaves(actor.user?.id ?? null);
  const staffCount = (usersQuery.data ?? []).filter(
    (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
  ).length;

  const cards = [
    {
      label: "Active staff",
      value: usersQuery.isLoading ? "…" : String(staffCount),
      icon: Users,
    },
    {
      label: "Departments",
      value: departmentsQuery.isLoading ? "…" : String(departmentsQuery.data?.length ?? 0),
      icon: Building2,
    },
    {
      label: "Leave queue",
      value: hrLeaves.isLoading ? "…" : String(hrLeaves.data?.items.length ?? 0),
      icon: Shield,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow={workspace.eyebrow} title={workspace.headerTitle} />
      <p className="mb-6 font-sans text-sm text-slate-500 dark:text-slate-400">
        Review campus staff and keep people records current.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-border dark:bg-card/90"
          >
            <div className="flex items-center gap-2 font-sans text-xs text-slate-500 dark:text-slate-400">
              <card.icon className="size-3.5" />
              {card.label}
            </div>
            <div className="mt-3 font-sans text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {card.value}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/staff"
          className="btn-primary inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Open staff directory
        </Link>
        <Link
          href="/leaves/approvals"
          className="btn-primary inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Leave Approvals
        </Link>
        <Link
          href="/policies"
          className="btn-primary inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Policies
        </Link>
        <Link
          href="/helpdesk"
          className="btn-outline inline-flex h-10 items-center rounded-lg px-4 font-sans text-sm font-medium cursor-pointer"
        >
          Helpdesk
        </Link>
      </div>
    </div>
  );
}
