"use client";

import Link from "next/link";
import { Armchair, Boxes, Building2, LifeBuoy, Shield, Users } from "lucide-react";
import { Dashboard } from "@/components/erp/Dashboard";
import { PageHeader } from "@/components/erp/AppShell";
import { DiTicketQueue } from "@/components/erp/helpdesk/DiTicketQueue";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useDepartments } from "@/hooks/use-departments";
import { useUsers } from "@/hooks/use-users";
import { useHrPendingLeaves } from "@/hooks/use-leave";
import { useAssets, useProcurement } from "@/hooks/use-assets";
import { useTicketSummary } from "@/hooks/use-tickets";
import { isStaffDashboard, type DashboardView } from "@/lib/dashboard-view";

export function HomeDashboard() {
  const { view } = useDashboardView();
  if (isStaffDashboard(view)) return <Dashboard />;
  return <RoleDashboard view={view} />;
}

function RoleDashboard({ view }: { view: Exclude<DashboardView, "EMPLOYEE" | "HOD"> }) {
  const actor = useDashboardActor();
  const { workspace } = actor;
  const usersQuery = useUsers();
  const departmentsQuery = useDepartments();
  const ticketSummary = useTicketSummary(actor.user?.id ?? null, view);
  const itAssets = useAssets({ category: "IT" }, { enabled: view === "DI" });
  const nonItAssets = useAssets({ category: "NON_IT" }, { enabled: view === "ADMIN_LOGISTICS" });
  const procurement = useProcurement(undefined, { enabled: view === "ADMIN_LOGISTICS" });
  const itAssetCount = (itAssets.data ?? []).length;
  const nonItAssetCount = (nonItAssets.data ?? []).length;
  const openProcurement = (procurement.data ?? []).filter(
    (request) => request.status !== "HANDED_OVER" && request.status !== "REJECTED",
  ).length;
  const hrLeaves = useHrPendingLeaves(view === "HR" ? actor.user?.id ?? null : null);
  const staffCount = (usersQuery.data ?? []).filter(
    (user) => user.status !== "RESIGNED" && user.status !== "TERMINATED",
  ).length;

  const copy = {
    HR: {
      blurb: "Review campus staff and keep people records current.",
      cards: [
        { label: "Active staff", value: usersQuery.isLoading ? "…" : String(staffCount), icon: Users },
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
      ],
    },
    ADMIN_LOGISTICS: {
      blurb: "Campus operations, Non-IT assets, and procurement for the campus.",
      cards: [
        {
          label: "Non-IT assets",
          value: nonItAssets.isLoading ? "…" : String(nonItAssetCount),
          icon: Armchair,
        },
        { label: "Active staff", value: usersQuery.isLoading ? "…" : String(staffCount), icon: Users },
        {
          label: "Open procurement",
          value: procurement.isLoading ? "…" : String(openProcurement),
          icon: LifeBuoy,
        },
      ],
    },
    DI: {
      blurb: "Campus systems, access, and IT support.",
      cards: [
        { label: "Systems", value: "Healthy", icon: Shield },
        {
          label: "Open tickets",
          value: ticketSummary.isLoading ? "…" : String(ticketSummary.data?.active ?? 0),
          icon: LifeBuoy,
        },
        {
          label: "IT assets",
          value: itAssets.isLoading ? "…" : String(itAssetCount),
          icon: Boxes,
        },
      ],
    },
  }[view];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow={workspace.eyebrow} title={workspace.headerTitle} />
      <p className="mb-6 font-sans text-sm text-slate-500 dark:text-slate-400">{copy.blurb}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {copy.cards.map((card) => (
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
          className="inline-flex h-10 items-center rounded-lg bg-steel px-4 font-sans text-sm font-medium text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          Open staff directory
        </Link>
        {view === "HR" && (
          <Link
            href="/leaves/approvals"
            className="inline-flex h-10 items-center rounded-lg bg-steel px-4 font-sans text-sm font-medium text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] dark:bg-primary"
          >
            Leave Approvals
          </Link>
        )}
        <Link
          href="/helpdesk"
          className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
        >
          Helpdesk
        </Link>
        {view === "ADMIN_LOGISTICS" && (
          <>
            <Link
              href="/inventory"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
            >
              Non-IT Assets
            </Link>
            <Link
              href="/reports"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
            >
              Reports
            </Link>
          </>
        )}
        {view === "DI" && (
          <>
            <Link
              href="/assets"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
            >
              IT Assets
            </Link>
            <Link
              href="/work-log"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
            >
              Work log
            </Link>
            <Link
              href="/reports"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200/80 px-4 font-sans text-sm font-medium hover:bg-muted dark:border-border"
            >
              Reports
            </Link>
          </>
        )}
      </div>

      {view === "DI" && actor.user?.id && <DiTicketQueue actorUserId={actor.user.id} />}
    </div>
  );
}
