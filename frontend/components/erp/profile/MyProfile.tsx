"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, Mail, Package, UserRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { MyAssetsWorkspace } from "@/components/erp/assets/MyAssetsWorkspace";
import { TabNotificationBell } from "@/components/erp/notifications/TabNotificationBell";
import { ProfileFiles } from "@/components/erp/profile/ProfileFiles";
import { ProfileHero } from "@/components/erp/profile/ProfileHero";
import { ProfileLetters } from "@/components/erp/profile/ProfileLetters";
import { ProfileOverview } from "@/components/erp/profile/ProfileOverview";
import { ProfileStats } from "@/components/erp/profile/ProfileStats";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useAssets } from "@/hooks/use-assets";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useLetters } from "@/hooks/use-letters";
import { useAutoReadNotifications } from "@/hooks/use-notifications";
import { useSubTabNotificationCounts } from "@/hooks/use-tab-notification-bells";
import { useUpdateProfile } from "@/hooks/use-users";
import type { NotificationType } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const PROFILE_FILES_NOTICE_TYPES: NotificationType[] = [
  "SALARY_SLIP_UPLOADED",
  "STAFF_REQUEST_COMPLETED",
];
const PROFILE_LETTERS_NOTICE_TYPES: NotificationType[] = ["LETTER_UPLOADED"];
const PROFILE_ASSETS_NOTICE_TYPES: NotificationType[] = [
  "ASSET_ASSIGNED",
  "ASSET_HANDOVER",
  "ASSET_RETURN",
  "ASSET_CLEARANCE",
  "ASSET_REPAIR_UPDATED",
];

const BASE_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: UserRound,
    active: "bg-[#071b3c] text-white shadow-sm",
  },
  {
    id: "files",
    label: "Files",
    icon: FileText,
    active: "bg-amber-500 text-white shadow-sm",
  },
  {
    id: "letters",
    label: "Letters",
    icon: Mail,
    active: "bg-violet-600 text-white shadow-sm",
  },
] as const;

const ASSETS_TAB = {
  id: "assets",
  label: "Assets",
  icon: Package,
  active: "bg-teal-600 text-white shadow-sm",
} as const;

type BaseTabId = (typeof BASE_TABS)[number]["id"];
type TabId = BaseTabId | typeof ASSETS_TAB.id;

function readTab(value: string | null, allowAssets: boolean): TabId {
  if (value === "files" || value === "letters") return value;
  if (value === "assets" && allowAssets) return "assets";
  return "overview";
}

export function MyProfile() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  // Employee / HOD / COO self-service profile with assigned Assets tab.
  const canViewProfile = view === "EMPLOYEE" || view === "HOD" || view === "COO";
  const showAssetsTab = canViewProfile;
  const user = canViewProfile ? actor.detail : undefined;
  const meQuery = actor.query;
  const updateProfile = useUpdateProfile(user?.id ?? null);
  const lettersQuery = useLetters(user?.id ?? null);
  const myAssetsQuery = useAssets(
    { userId: user?.id ?? undefined },
    { enabled: Boolean(user?.id && showAssetsTab) },
  );
  const assetCount = myAssetsQuery.data?.length ?? 0;
  const tabs = useMemo(
    () => (showAssetsTab ? [...BASE_TABS, ASSETS_TAB] : [...BASE_TABS]),
    [showAssetsTab],
  );
  const tab = readTab(searchParams.get("tab"), showAssetsTab);
  const subTabCounts = useSubTabNotificationCounts(user?.id ?? null, view);
  const profileAutoReadTarget = useMemo(() => {
    if (tab === "files") return { types: PROFILE_FILES_NOTICE_TYPES };
    if (tab === "letters") return { types: PROFILE_LETTERS_NOTICE_TYPES };
    if (tab === "assets") return { types: PROFILE_ASSETS_NOTICE_TYPES };
    return null;
  }, [tab]);
  useAutoReadNotifications(user?.id ?? null, profileAutoReadTarget);

  useEffect(() => {
    if (!ready) return;
    if (!canViewProfile) {
      router.replace("/");
    }
  }, [canViewProfile, ready, router]);

  const setTab = (next: TabId) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    if (next !== "assets") params.delete("asset");
    const qs = params.toString();
    router.push(qs ? `/profile?${qs}` : "/profile");
  };

  if (!ready || !canViewProfile) {
    return <ProfileSkeleton />;
  }

  if (meQuery.isLoading) {
    return <ProfileSkeleton />;
  }

  if (meQuery.isError || !user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200/80 bg-white/90 p-8 text-center shadow-sm dark:border-border dark:bg-card/90">
        <h1 className="font-sans text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Profile unavailable
        </h1>
        <p className="mt-2 font-sans text-sm text-slate-500 dark:text-slate-400">
          {meQuery.error instanceof Error
            ? meQuery.error.message
            : "Could not load this staff profile. Check that the backend is running."}
        </p>
        <button
          type="button"
          onClick={() => void meQuery.refetch()}
          className="btn-primary mt-4 h-9 rounded-lg px-4 text-sm font-medium hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ProfileHero
        user={user}
        uploading={updateProfile.isPending}
        onImageChange={(field, value) =>
          updateProfile.mutateAsync({ [field]: value }).then(() => {
            toast.success(field === "bannerImageUrl" ? "Banner updated" : "Photo updated");
          })
        }
      />
      <ProfileStats user={user} />

      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1 dark:border-border dark:bg-card/80">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "relative flex h-10 min-w-[7.5rem] flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-all hover:scale-[1.01] active:scale-[0.99] sm:flex-none",
                active
                  ? item.active
                  : "text-slate-600 hover:bg-muted dark:text-slate-300",
              )}
            >
              <motion.span
                animate={active ? { rotate: [0, -10, 10, 0], scale: [1, 1.15, 1] } : { scale: 1 }}
                transition={{ duration: 0.55 }}
              >
                <item.icon className="size-4" />
              </motion.span>
              {item.label}
              {item.id === "assets" && assetCount > 0 && (
                <span
                  className={cn(
                    "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
                  )}
                >
                  {assetCount}
                </span>
              )}
              {item.id === "files" && (subTabCounts["profile:files"] ?? 0) > 0 && (
                <TabNotificationBell
                  variant="inline"
                  count={subTabCounts["profile:files"] ?? 0}
                />
              )}
              {item.id === "letters" &&
                (subTabCounts["profile:letters"] ?? 0) > 0 && (
                  <TabNotificationBell
                    variant="inline"
                    count={subTabCounts["profile:letters"] ?? 0}
                  />
                )}
              {item.id === "assets" && (subTabCounts["profile:assets"] ?? 0) > 0 && (
                <TabNotificationBell
                  variant="inline"
                  count={subTabCounts["profile:assets"] ?? 0}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          {tab === "overview" && (
            <ProfileOverview
              user={user}
              saving={updateProfile.isPending}
              onSaveBio={(bio) => updateProfile.mutateAsync({ bio })}
            />
          )}
          {tab === "files" && (
            <ProfileFiles
              user={user}
              saving={updateProfile.isPending}
              onUploadCv={(payload) => updateProfile.mutateAsync(payload)}
            />
          )}
          {tab === "letters" && (
            <ProfileLetters
              user={user}
              letters={lettersQuery.data ?? []}
              loading={lettersQuery.isLoading}
              canUpload={false}
            />
          )}
          {tab === "assets" && showAssetsTab && (
            <MyAssetsWorkspace embedded basePath="/profile" />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 dark:border-border dark:bg-card/90">
        <div className="h-40 animate-pulse bg-muted sm:h-52" />
        <div className="space-y-3 p-6">
          <div className="h-6 w-48 animate-pulse rounded bg-muted" />
          <div className="h-4 w-72 animate-pulse rounded bg-muted" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
