"use client";

import { ClipboardCheck, FileStack, ShoppingCart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { PageHeader } from "@/components/erp/AppShell";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { ProcurementWorkspace } from "@/components/erp/assets/ProcurementWorkspace";
import { PoliciesWorkspace } from "@/components/erp/policies/PoliciesWorkspace";
import { cn } from "@/lib/utils";

export type ApprovalsTab = "policy" | "procurement";

function readTab(value: string | null): ApprovalsTab {
  return value === "procurement" ? "procurement" : "policy";
}

export function ApprovalsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const requestedTab = readTab(searchParams.get("tab"));
  const isCoo = view === "COO";
  const isAdmin = view === "ADMIN_LOGISTICS";
  const isDi = view === "DI";
  const allowed = isCoo || isAdmin || isDi;
  // Admin & DI use /policies for campus policies; Approvals is procurement only.
  const showPolicyTab = isCoo;
  const tab: ApprovalsTab = showPolicyTab ? requestedTab : "procurement";

  useEffect(() => {
    if (!ready) return;
    if (!allowed) {
      router.replace("/");
      return;
    }
    // Legacy ?tab=policy (or missing tab) for Admin/DI → procurement.
    if (!showPolicyTab && requestedTab !== "procurement") {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "procurement");
      params.delete("id");
      router.replace(`/approvals?${params.toString()}`);
    }
  }, [allowed, ready, requestedTab, router, searchParams, showPolicyTab]);

  const setTab = (next: ApprovalsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    if (next === "policy") {
      params.delete("request");
      params.delete("quote");
      params.delete("new");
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
    ? "Review campus policy documents and procurement (IT + Non-IT) in one place."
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

      {showPolicyTab && (
        <div
          className="inline-flex rounded-xl border border-slate-200/80 bg-white/90 p-1 dark:border-border dark:bg-card/90"
          role="tablist"
          aria-label="Approvals sections"
        >
          <TabButton
            active={tab === "policy"}
            onClick={() => setTab("policy")}
            icon={FileStack}
            label="Policy Approvals"
          />
          <TabButton
            active={tab === "procurement"}
            onClick={() => setTab("procurement")}
            icon={ShoppingCart}
            label="Procurement"
          />
        </div>
      )}

      {tab === "policy" && showPolicyTab ? (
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
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof ClipboardCheck;
  label: string;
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
    </button>
  );
}
