"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, Mail, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ProfileFiles } from "@/components/erp/profile/ProfileFiles";
import { ProfileHero } from "@/components/erp/profile/ProfileHero";
import { ProfileLetters } from "@/components/erp/profile/ProfileLetters";
import { ProfileOverview } from "@/components/erp/profile/ProfileOverview";
import { ProfileStats } from "@/components/erp/profile/ProfileStats";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useLetters } from "@/hooks/use-letters";
import { useUpdateProfile } from "@/hooks/use-users";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "overview", label: "Overview", icon: UserRound },
  { id: "files", label: "Files", icon: FileText },
  { id: "letters", label: "Letters", icon: Mail },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function MyProfile() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  // Employee self-service profile; COO is also an employee. HOD keeps prior behavior (no Profile page).
  const canViewProfile = view === "EMPLOYEE" || view === "COO";
  const user = canViewProfile ? actor.detail : undefined;
  const meQuery = actor.query;
  const updateProfile = useUpdateProfile(user?.id ?? null);
  const lettersQuery = useLetters(user?.id ?? null);
  const [tab, setTab] = useState<TabId>("overview");

  useEffect(() => {
    if (!ready) return;
    if (!canViewProfile) {
      router.replace("/");
    }
  }, [canViewProfile, ready, router]);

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
        onImageChange={(field, value) => {
          void updateProfile.mutateAsync({ [field]: value }).then(() => {
            toast.success(field === "bannerImageUrl" ? "Banner updated" : "Photo updated");
          });
        }}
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
                  ? "bg-[#071b3c] text-white dark:bg-primary"
                  : "text-slate-600 hover:bg-muted dark:text-slate-300",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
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
