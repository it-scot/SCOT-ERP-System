"use client";

import { CalendarCheck, ClipboardCheck, FileStack, ShoppingCart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ProcurementWorkspace } from "@/components/erp/assets/ProcurementWorkspace";
import { LeaveApprovalsWorkspace } from "@/components/erp/leave/LeaveApprovalsWorkspace";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { PoliciesWorkspace } from "@/components/erp/policies/PoliciesWorkspace";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import { cn } from "@/lib/utils";

export type ApprovalsTab = "leave" | "policy" | "procurement";

function readTab(value: string | null, isCoo: boolean): ApprovalsTab {
  if (value === "procurement") return "procurement";
  if (value === "policy") return "policy";
  if (value === "leave") return "leave";
  // COO default: Leave first; Admin/DI never use leave here.
  return isCoo ? "leave" : "procurement";
}

export function ApprovalsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const subTabCounts = useSubTabNotificationCounts(actor.user?.id ?? null, view);
  const isCoo = view === "COO";
  const isAdmin = view === "ADMIN_LOGISTICS";
  const isDi = view === "DI";
  const allowed = isCoo || isAdmin || isDi;
  // Admin & DI use /policies for campus policies; Approvals is procurement only.
  const showPolicyTab = isCoo;
  const showLeaveTab = isCoo;
  const requestedTab = readTab(searchParams.get("tab"), isCoo);
  const tab: ApprovalsTab = showLeaveTab || showPolicyTab ? requestedTab : "procurement";

  useEffect(() => {
    if (!ready) return;
    if (!allowed) {
      router.replace("/");
      return;
    }
    // Legacy ?tab=policy (or missing / leave) for Admin/DI → procurement.
    if (!showLeaveTab && !showPolicyTab && requestedTab !== "procurement") {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "procurement");
      params.delete("id");
      router.replace(`/approvals?${params.toString()}`);
      return;
    }
    // COO without an explicit tab → Leave.
    if (showLeaveTab && !searchParams.get("tab")) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "leave");
      router.replace(`/approvals?${params.toString()}`);
    }
  }, [allowed, ready, requestedTab, router, searchParams, showLeaveTab, showPolicyTab]);

  const setTab = (next: ApprovalsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    if (next === "leave") {
      params.delete("request");
      params.delete("quote");
      params.delete("new");
      // keep leave detail `id` only when staying on leave — clear when entering fresh
      params.delete("id");
    }
    if (next === "policy") {
      params.delete("request");
      params.delete("quote");
      params.delete("new");
      // Drop leave detail id so Policies does not treat it as a document id.
      params.delete("id");
    }
    if (next === "procurement") {
      params.delete("id");
    }
    router.push(`/approvals?${params.toString()}`);
  };

  if (!ready || !allowed) {
    return (
      <div className="mx-auto max-w-7xl space-y-3">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  const eyebrow = isCoo
    ? "COO"
    : isDi
      ? "Digital Infrastructure"
      : "Admin & Logistics";

  const blurb = isCoo
    ? "Review leave from your reports, campus policies, and procurement (IT + Non-IT) in one place."
    : isDi
      ? "Review your IT procurement requests. Create new requests from IT Assets. Campus policies live under Policies."
      : "Manage procurement (DI IT requests + Admin Non-IT). Campus policies live under Policies.";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader eyebrow={eyebrow} title="Approvals">
        <p className="max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
          {blurb}
        </p>
      </PageHeader>

      {(showLeaveTab || showPolicyTab) && (
        <div
          className="inline-flex flex-wrap rounded-xl border border-slate-200/80 bg-white/90 p-1 dark:border-border dark:bg-card/90"
          role="tablist"
          aria-label="Approvals sections"
        >
          {showLeaveTab && (
            <TabButton
              active={tab === "leave"}
              onClick={() => setTab("leave")}
              icon={CalendarCheck}
              label="Leave"
              bellCount={subTabCounts["approvals:leave"] ?? 0}
            />
          )}
          {showPolicyTab && (
            <TabButton
              active={tab === "policy"}
              onClick={() => setTab("policy")}
              icon={FileStack}
              label="Policy Approvals"
              bellCount={subTabCounts["approvals:policy"] ?? 0}
            />
          )}
          <TabButton
            active={tab === "procurement"}
            onClick={() => setTab("procurement")}
            icon={ShoppingCart}
            label="Procurement"
            bellCount={subTabCounts["approvals:procurement"] ?? 0}
          />
        </div>
      )}

      {tab === "leave" && showLeaveTab ? (
        <LeaveApprovalsWorkspace embedded />
      ) : tab === "policy" && showPolicyTab ? (
        <PoliciesWorkspace embedded basePath="/approvals" />
      ) : (
        <ProcurementWorkspace embedded />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
  bellCount = 0,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof ClipboardCheck;
  label: string;
  bellCount?: number;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer",
        active
          ? "bg-navy text-white shadow-sm dark:bg-gold dark:text-navy"
          : "text-slate-500 hover:bg-muted hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
      )}
    >
      <Icon className="size-3.5" />
      {label}
      <TabNotificationBell count={bellCount} variant="inline" />
    </button>
  );
}
