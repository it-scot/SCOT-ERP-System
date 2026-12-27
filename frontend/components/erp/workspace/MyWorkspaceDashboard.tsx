"use client";

import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Search,
  Star,
  Tag,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GoogleConnectBanner } from "@/components/erp/workspace/GoogleConnectBanner";
import {
  GoogleClassroomIcon,
  GoogleDocsIcon,
  GoogleMeetIcon,
  GoogleSheetsIcon,
} from "@/components/erp/workspace/GoogleIcons";
import { WorkspaceClassroomPanel } from "@/components/erp/workspace/WorkspaceClassroomPanel";
import { WorkspaceFileBrowser } from "@/components/erp/workspace/WorkspaceFileBrowser";
import { WorkspaceLabelsManager } from "@/components/erp/workspace/WorkspaceLabelsManager";
import { WorkspaceMeetPanel } from "@/components/erp/workspace/WorkspaceMeetPanel";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import {
  useWorkspaceLabels,
  useWorkspaceMutations,
  useWorkspaceSearch,
  useWorkspaceStatus,
  useWorkspaceSummary,
  workspaceQueryKeys,
} from "@/hooks/use-workspace";
import {
  formatWorkspaceDateTime,
  type WorkspaceFileItem,
} from "@/lib/workspace";
import { cn } from "@/lib/utils";

type WorkspaceTab = "sheets" | "docs" | "classroom" | "meet";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled before permissions were granted.",
  expired_state: "Your Google connection session expired. Please try connecting again.",
  invalid_state: "Invalid OAuth state received. Please try connecting again.",
  replayed_state: "This sign-in link was already used. Please click Connect again.",
  browser_mismatch:
    "Sign-in must complete in the same browser session that started it. Please click Connect again.",
  domain_not_allowed:
    "Please sign in using an authorized organization Google Workspace account.",
  oauth_failed: "Could not complete Google authentication. Please try again.",
};

export function MyWorkspaceDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useDashboardActor();
  const userId = user?.id ?? null;

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("sheets");
  const [globalQuery, setGlobalQuery] = useState("");
  const [debouncedGlobalQuery, setDebouncedGlobalQuery] = useState("");
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const id = window.setTimeout(
      () => setDebouncedGlobalQuery(globalQuery.trim()),
      250,
    );
    return () => window.clearTimeout(id);
  }, [globalQuery]);

  useEffect(() => {
    const connectedParam = searchParams.get("connected");
    const err = searchParams.get("error");
    const allowedDomain = searchParams.get("allowedDomain");
    if (connectedParam === "1") {
      setBannerMessage({
        tone: "success",
        text: "Google Workspace connected successfully! Syncing your Classroom deadlines and Google Meet schedule to your Overview Calendar.",
      });
      router.replace("/workspace", { scroll: false });
      const timer = window.setTimeout(() => {
        void queryClient.invalidateQueries({
          queryKey: workspaceQueryKeys(userId).all,
        });
      }, 3500);
      return () => window.clearTimeout(timer);
    } else if (err) {
      const base =
        OAUTH_ERROR_MESSAGES[err] ??
        `Google authentication returned an error (${err}).`;
      setBannerMessage({
        tone: "error",
        text:
          err === "domain_not_allowed" && allowedDomain
            ? `Only @${allowedDomain} Google Workspace accounts are allowed.`
            : base,
      });
      router.replace("/workspace", { scroll: false });
    }
  }, [searchParams, router, queryClient, userId]);

  const statusQuery = useWorkspaceStatus(userId);
  const connected = Boolean(statusQuery.data?.connected);
  const summaryQuery = useWorkspaceSummary(userId, connected);
  const labelsQuery = useWorkspaceLabels(userId);
  const searchQuery = useWorkspaceSearch(userId, debouncedGlobalQuery, connected);
  const mutations = useWorkspaceMutations(userId);

  const labels = labelsQuery.data ?? [];
  const counts = summaryQuery.data?.counts;
  const warnings = summaryQuery.data?.warnings ?? [];

  const handleConnect = async () => {
    setBannerMessage(null);
    try {
      const res = await mutations.connect.mutateAsync("/workspace");
      window.location.href = res.authUrl;
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not initiate Google sign-in.",
      });
    }
  };

  const handleSync = async (scope: "ALL" | "CLASSROOM" | "MEET" = "ALL") => {
    setBannerMessage(null);
    try {
      const res = await mutations.sync.mutateAsync(scope);
      setBannerMessage({
        tone: "success",
        text: res.synced
          ? `Workspace synced (${res.itemsSynced} calendar & meeting items updated).`
          : res.warnings[0] ?? "Workspace is up to date.",
      });
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Workspace sync failed.",
      });
    }
  };

  const handleDisconnect = async () => {
    setBannerMessage(null);
    try {
      await mutations.disconnect.mutateAsync();
      setBannerMessage({
        tone: "success",
        text: "Google account disconnected and synced calendar events cleared.",
      });
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not disconnect Google account.",
      });
      throw err;
    }
  };

  const handleToggleFavourite = async (file: WorkspaceFileItem) => {
    try {
      await mutations.toggleFavourite.mutateAsync({
        googleFileId: file.googleFileId,
        resourceType: file.type,
        isFavourite: !file.isFavourite,
        cachedTitle: file.name,
        webViewLink: file.webViewLink,
      });
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text:
          err instanceof Error ? err.message : "Could not update favourite.",
      });
    }
  };

  const handleSetFileLabels = (file: WorkspaceFileItem, labelIds: string[]) =>
    mutations.setFileLabels.mutateAsync({
      googleFileId: file.googleFileId,
      resourceType: file.type,
      labelIds,
      cachedTitle: file.name,
      webViewLink: file.webViewLink,
    });

  const handleRecordAccess = (file: WorkspaceFileItem) => {
    void mutations.recordAccess
      .mutateAsync({
        googleFileId: file.googleFileId,
        resourceType: file.type,
        cachedTitle: file.name,
        webViewLink: file.webViewLink,
      })
      .catch(() => {
        // Non-blocking telemetry
      });
  };

  const showGlobalSearchResults =
    connected && debouncedGlobalQuery.length >= 2;

  const appCards: Array<{
    id: WorkspaceTab;
    title: string;
    subtitle: string;
    metric: string;
    accent: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "sheets",
      title: "Google Sheets",
      subtitle: "Spreadsheets & reports",
      metric: counts ? `${counts.sheets} files` : "—",
      accent:
        "hover:border-emerald-300 data-[active=true]:border-emerald-500 data-[active=true]:ring-2 data-[active=true]:ring-emerald-500/20",
      icon: <GoogleSheetsIcon className="size-7" />,
    },
    {
      id: "docs",
      title: "Google Docs",
      subtitle: "Documents & notes",
      metric: counts ? `${counts.docs} files` : "—",
      accent:
        "hover:border-blue-300 data-[active=true]:border-blue-500 data-[active=true]:ring-2 data-[active=true]:ring-blue-500/20",
      icon: <GoogleDocsIcon className="size-7" />,
    },
    {
      id: "classroom",
      title: "Google Classroom",
      subtitle: "Courses & deadlines",
      metric: counts
        ? `${counts.courses} courses · ${counts.upcomingDeadlines} due`
        : "—",
      accent:
        "hover:border-indigo-300 data-[active=true]:border-indigo-500 data-[active=true]:ring-2 data-[active=true]:ring-indigo-500/20",
      icon: <GoogleClassroomIcon className="size-7" />,
    },
    {
      id: "meet",
      title: "Google Meet",
      subtitle: "Schedule & join meetings",
      metric: counts ? `${counts.upcomingMeetings} upcoming` : "—",
      accent:
        "hover:border-teal-300 data-[active=true]:border-teal-500 data-[active=true]:ring-2 data-[active=true]:ring-teal-500/20",
      icon: <GoogleMeetIcon className="size-7" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Title & Quick Link to Overview Calendar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-sans text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            My Workspace
          </h1>
          <p className="mt-1 font-sans text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            Centralized Google Workspace hub for your Sheets, Docs, Classroom courses, and Google Meet schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {connected && counts && (
            <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Star className="size-3.5 fill-amber-400 text-amber-500" />
                <strong>{counts.favourites}</strong> Favourites
              </span>
              <span className="inline-flex items-center gap-1">
                <Tag className="size-3.5 text-blue-500" />
                <strong>{counts.labels}</strong> Labels
              </span>
            </div>
          )}
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CalendarDays className="size-3.5 text-blue-600" />
            Overview Calendar
          </Link>
        </div>
      </div>

      {/* Feedback Banner */}
      {bannerMessage && (
        <div
          className={cn(
            "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium",
            bannerMessage.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200",
          )}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.tone === "success" ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" />
            )}
            {bannerMessage.text}
          </span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setBannerMessage(null)}
            className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* OAuth Connection Header / Onboarding Card */}
      {statusQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
            Could not check Google Workspace connection status
          </p>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
            {statusQuery.error instanceof Error
              ? statusQuery.error.message
              : "Please ensure the backend server is reachable and try again."}
          </p>
          <button
            type="button"
            onClick={() => void statusQuery.refetch()}
            className="mt-3 cursor-pointer rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <GoogleConnectBanner
          status={statusQuery.data}
          connecting={mutations.connect.isPending}
          syncing={mutations.sync.isPending}
          disconnecting={mutations.disconnect.isPending}
          onConnect={() => void handleConnect()}
          onSync={() => void handleSync("ALL")}
          onDisconnect={handleDisconnect}
          onOpenLabels={() => setLabelsOpen(true)}
        />
      )}

      {/* Non-fatal Partial Warnings (e.g., non-academic user without Classroom) */}
      {connected && warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          {warnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      {/* Connected Workspace Hub */}
      {connected && (
        <>
          {/* Global Workspace Search Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search across Google Sheets, Docs, Classroom courses, assignments, and Google Meet..."
              className="h-11 w-full rounded-2xl border border-slate-200/90 bg-white pl-11 pr-10 font-sans text-sm text-slate-900 shadow-xs outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
            {globalQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setGlobalQuery("")}
                className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          {/* Global Search Results Panel */}
          {showGlobalSearchResults ? (
            <div className="space-y-4 rounded-2xl border border-blue-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-blue-900/70 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                  Search results for &ldquo;{globalQuery.trim()}&rdquo;
                </h3>
                <button
                  type="button"
                  onClick={() => setGlobalQuery("")}
                  className="cursor-pointer text-xs font-medium text-blue-600 hover:underline"
                >
                  Back to Workspace
                </button>
              </div>

              {searchQuery.isLoading ? (
                <div className="space-y-2">
                  <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                  <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                </div>
              ) : searchQuery.data ? (
                (() => {
                  const res = searchQuery.data;
                  const total =
                    res.sheets.length +
                    res.docs.length +
                    res.courses.length +
                    res.activities.length +
                    res.meetings.length;
                  if (total === 0) {
                    return (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No matching Google Sheets, Docs, Classroom items, or Meetings found.
                      </p>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {res.sheets.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                            Google Sheets ({res.sheets.length})
                          </p>
                          {res.sheets.map((f) => (
                            <a
                              key={f.googleFileId}
                              href={f.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleRecordAccess(f)}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs hover:bg-emerald-50/40 dark:border-slate-800 dark:hover:bg-emerald-950/40"
                            >
                              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                {f.name}
                              </span>
                              <ExternalLink className="size-3.5 shrink-0 text-slate-400" />
                            </a>
                          ))}
                        </div>
                      )}
                      {res.docs.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                            Google Docs ({res.docs.length})
                          </p>
                          {res.docs.map((f) => (
                            <a
                              key={f.googleFileId}
                              href={f.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleRecordAccess(f)}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-blue-950/40"
                            >
                              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                {f.name}
                              </span>
                              <ExternalLink className="size-3.5 shrink-0 text-slate-400" />
                            </a>
                          ))}
                        </div>
                      )}
                      {(res.courses.length > 0 || res.activities.length > 0) && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
                            Google Classroom ({res.courses.length + res.activities.length})
                          </p>
                          {res.courses.map((c) => (
                            <a
                              key={c.id}
                              href={c.alternateLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:bg-indigo-950/40"
                            >
                              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                Course: {c.name}
                              </span>
                              <ExternalLink className="size-3.5 shrink-0 text-slate-400" />
                            </a>
                          ))}
                          {res.activities.map((a) => (
                            <a
                              key={`${a.courseId}:${a.id}`}
                              href={a.alternateLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:bg-indigo-950/40"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                  {a.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {a.courseName}
                                </p>
                              </div>
                              <ExternalLink className="size-3.5 shrink-0 text-slate-400" />
                            </a>
                          ))}
                        </div>
                      )}
                      {res.meetings.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-green-700 dark:text-green-400">
                            Google Meet ({res.meetings.length})
                          </p>
                          {res.meetings.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs dark:border-slate-800"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                  {m.title}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {formatWorkspaceDateTime(m.startAt)} · {m.displayStatus}
                                </p>
                              </div>
                              {m.meetUrl && !m.isPast && (
                                <a
                                  href={m.meetUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Join
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : null}
            </div>
          ) : (
            <>
              {/* Four Dedicated Google Workspace Application Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {appCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    aria-pressed={activeTab === card.id}
                    data-active={activeTab === card.id}
                    onClick={() => setActiveTab(card.id)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/90",
                      card.accent,
                    )}
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-slate-50 ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700">
                      {card.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                        {card.title}
                      </p>
                      <p className="truncate font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        {card.subtitle}
                      </p>
                      <p className="mt-1 truncate font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {card.metric}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Active Application Section */}
              {activeTab === "sheets" && (
                <WorkspaceFileBrowser
                  userId={userId}
                  type="SHEET"
                  labels={labels}
                  onOpenLabelsManager={() => setLabelsOpen(true)}
                  onToggleFavourite={handleToggleFavourite}
                  onSetFileLabels={handleSetFileLabels}
                  onRecordAccess={handleRecordAccess}
                />
              )}

              {activeTab === "docs" && (
                <WorkspaceFileBrowser
                  userId={userId}
                  type="DOC"
                  labels={labels}
                  onOpenLabelsManager={() => setLabelsOpen(true)}
                  onToggleFavourite={handleToggleFavourite}
                  onSetFileLabels={handleSetFileLabels}
                  onRecordAccess={handleRecordAccess}
                />
              )}

              {activeTab === "classroom" && (
                <WorkspaceClassroomPanel
                  userId={userId}
                  syncing={mutations.sync.isPending}
                  onSyncClassroom={() => handleSync("CLASSROOM")}
                />
              )}

              {activeTab === "meet" && (
                <WorkspaceMeetPanel
                  userId={userId}
                  busy={
                    mutations.createMeeting.isPending ||
                    mutations.updateMeeting.isPending ||
                    mutations.cancelMeeting.isPending ||
                    mutations.sync.isPending
                  }
                  onCreateMeeting={(payload) =>
                    mutations.createMeeting.mutateAsync(payload)
                  }
                  onUpdateMeeting={(id, payload) =>
                    mutations.updateMeeting.mutateAsync({ id, payload })
                  }
                  onCancelMeeting={(id) =>
                    mutations.cancelMeeting.mutateAsync(id)
                  }
                  onSyncMeetings={() => handleSync("MEET")}
                />
              )}
            </>
          )}
        </>
      )}

      {/* Labels Manager Dialog */}
      <WorkspaceLabelsManager
        open={labelsOpen}
        onOpenChange={setLabelsOpen}
        labels={labels}
        busy={
          mutations.createLabel.isPending ||
          mutations.updateLabel.isPending ||
          mutations.deleteLabel.isPending ||
          mutations.seedStarters.isPending
        }
        onCreate={(payload) => mutations.createLabel.mutateAsync(payload)}
        onUpdate={(payload) => mutations.updateLabel.mutateAsync(payload)}
        onDelete={(id) => mutations.deleteLabel.mutateAsync(id)}
        onSeedStarters={() => mutations.seedStarters.mutateAsync()}
      />
    </div>
  );
}
