"use client";

import {
  AlertCircle,
  Clock,
  ExternalLink,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Star,
  Tag,
  User,
  Users,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  GoogleDocsIcon,
  GoogleSheetsIcon,
} from "@/components/erp/workspace/GoogleIcons";
import {
  useWorkspaceFiles,
  workspaceQueryKeys,
} from "@/hooks/use-workspace";
import {
  formatWorkspaceDateTime,
  listWorkspaceFiles,
  type WorkspaceFileFilterParams,
  type WorkspaceFileItem,
  type WorkspaceLabel,
  type WorkspaceResourceType,
} from "@/lib/workspace";
import { cn } from "@/lib/utils";

export function WorkspaceFileBrowser({
  userId,
  type,
  labels,
  onOpenLabelsManager,
  onToggleFavourite,
  onSetFileLabels,
  onRecordAccess,
}: {
  userId: string | null;
  type: WorkspaceResourceType;
  labels: WorkspaceLabel[];
  onOpenLabelsManager: () => void;
  onToggleFavourite: (file: WorkspaceFileItem) => void;
  onSetFileLabels: (file: WorkspaceFileItem, labelIds: string[]) => Promise<unknown>;
  onRecordAccess: (file: WorkspaceFileItem) => void;
}) {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [quickView, setQuickView] = useState<"all" | "favourites" | "recent">("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ownership, setOwnership] = useState<"all" | "owned" | "shared">("all");
  const [modifiedRange, setModifiedRange] = useState<"all" | "7d" | "30d" | "90d">("all");
  const [selectedLabelId, setSelectedLabelId] = useState<string>("");
  const [sortBy, setSortBy] = useState<"modifiedTime" | "name" | "owner">("modifiedTime");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const [taggingFile, setTaggingFile] = useState<WorkspaceFileItem | null>(null);
  const [draftLabelIds, setDraftLabelIds] = useState<string[]>([]);
  const [savingTags, setSavingTags] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(id);
  }, [search]);

  const filterParams = useMemo<WorkspaceFileFilterParams>(
    () => ({
      type,
      ownership,
      q: debouncedSearch || undefined,
      labelId: selectedLabelId || undefined,
      favourite: quickView === "favourites" ? true : undefined,
      recent: quickView === "recent" ? true : undefined,
      modifiedRange,
      sortBy: quickView === "recent" ? "lastAccessedAt" : sortBy,
      sortDir: quickView === "recent" ? "desc" : sortDir,
    }),
    [
      type,
      ownership,
      debouncedSearch,
      selectedLabelId,
      quickView,
      modifiedRange,
      sortBy,
      sortDir,
    ],
  );

  const filesQuery = useWorkspaceFiles(userId, filterParams, Boolean(userId));
  const files = filesQuery.data?.files ?? [];
  const permissionNotice = filesQuery.data?.permissionNotice ?? null;

  const handleManualRefresh = async () => {
    if (!userId || manualRefreshing) return;
    setManualRefreshing(true);
    try {
      const fresh = await listWorkspaceFiles({ ...filterParams, refresh: true });
      queryClient.setQueryData(
        workspaceQueryKeys(userId).files(filterParams),
        fresh,
      );
    } catch {
      void filesQuery.refetch();
    } finally {
      setManualRefreshing(false);
    }
  };

  const isSheet = type === "SHEET";
  const nounPlural = isSheet ? "Google Sheets" : "Google Docs";
  const nounSingular = isSheet ? "Spreadsheet" : "Document";

  const openOriginalFile = (file: WorkspaceFileItem) => {
    onRecordAccess(file);
    window.open(file.webViewLink, "_blank", "noopener,noreferrer");
  };

  const openTagDialog = (file: WorkspaceFileItem) => {
    setTagError(null);
    setTaggingFile(file);
    setDraftLabelIds(file.labels.map((l) => l.id));
  };

  const toggleDraftLabel = (labelId: string) => {
    setDraftLabelIds((prev) =>
      prev.includes(labelId)
        ? prev.filter((id) => id !== labelId)
        : [...prev, labelId],
    );
  };

  const saveTags = async () => {
    if (!taggingFile) return;
    setSavingTags(true);
    setTagError(null);
    try {
      await onSetFileLabels(taggingFile, draftLabelIds);
      setTaggingFile(null);
    } catch (err) {
      setTagError(
        err instanceof Error ? err.message : "Could not save labels.",
      );
    } finally {
      setSavingTags(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter & Organization Toolbar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-sm sm:p-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Quick View Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All ${nounPlural}` },
                { id: "favourites", label: "Favourites" },
                { id: "recent", label: "Recently Accessed" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickView(tab.id)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-semibold transition",
                  quickView === tab.id
                    ? isSheet
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                )}
              >
                {tab.id === "favourites" && <Star className="size-3.5" />}
                {tab.id === "recent" && <Clock className="size-3.5" />}
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search + Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${nounPlural.toLowerCase()} or owner...`}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filter by ownership"
              value={ownership}
              onChange={(e) =>
                setOwnership(e.target.value as "all" | "owned" | "shared")
              }
              className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">Owned &amp; Shared</option>
              <option value="owned">Owned by me</option>
              <option value="shared">Shared with me</option>
            </select>

            <select
              aria-label="Filter by modification date"
              value={modifiedRange}
              onChange={(e) =>
                setModifiedRange(e.target.value as "all" | "7d" | "30d" | "90d")
              }
              className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">Any date</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>

            <select
              aria-label="Sort files"
              disabled={quickView === "recent"}
              value={quickView === "recent" ? "recent:desc" : `${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [by, dir] = e.target.value.split(":") as [
                  "modifiedTime" | "name" | "owner",
                  "asc" | "desc",
                ];
                setSortBy(by);
                setSortDir(dir);
              }}
              className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {quickView === "recent" ? (
                <option value="recent:desc">Recently accessed</option>
              ) : (
                <>
                  <option value="modifiedTime:desc">Newest modified</option>
                  <option value="modifiedTime:asc">Oldest modified</option>
                  <option value="name:asc">Name (A–Z)</option>
                  <option value="name:desc">Name (Z–A)</option>
                  <option value="owner:asc">Owner (A–Z)</option>
                </>
              )}
            </select>

            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                aria-label="Card view"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "grid size-8 cursor-pointer place-items-center rounded-lg transition",
                  viewMode === "grid"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200",
                )}
              >
                <LayoutGrid className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode("list")}
                className={cn(
                  "grid size-8 cursor-pointer place-items-center rounded-lg transition",
                  viewMode === "list"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200",
                )}
              >
                <List className="size-3.5" />
              </button>
            </div>

            <button
              type="button"
              aria-label="Refresh files"
              disabled={manualRefreshing}
              onClick={() => void handleManualRefresh()}
              className="grid size-9 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={cn(
                  "size-3.5",
                  (manualRefreshing || filesQuery.isFetching) && "animate-spin",
                )}
              />
            </button>
          </div>
        </div>

        {/* Custom Labels Filter Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Tag className="size-3" />
            Labels:
          </span>
          <button
            type="button"
            onClick={() => setSelectedLabelId("")}
            className={cn(
              "h-6 cursor-pointer rounded-full px-2.5 text-[11px] font-semibold transition",
              !selectedLabelId
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300",
            )}
          >
            All
          </button>
          {labels.map((label) => {
            const active = selectedLabelId === label.id;
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => setSelectedLabelId(active ? "" : label.id)}
                className={cn(
                  "inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition",
                  active
                    ? "border-transparent text-white shadow-xs"
                    : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
                )}
                style={active ? { backgroundColor: label.color } : undefined}
              >
                {!active && (
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: label.color }}
                  />
                )}
                {label.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenLabelsManager}
            className="h-6 cursor-pointer rounded-full border border-dashed border-slate-300 px-2.5 text-[11px] font-medium text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400"
          >
            + Manage Labels
          </button>
        </div>
      </div>

      {/* Permission Notice */}
      {permissionNotice && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{permissionNotice}</p>
        </div>
      )}

      {/* Loading Skeleton */}
      {filesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
      ) : filesQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
            Could not load {nounPlural}
          </p>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
            {filesQuery.error instanceof Error
              ? filesQuery.error.message
              : "Please check your Google connection and try again."}
          </p>
          <button
            type="button"
            onClick={() => void filesQuery.refetch()}
            className="mt-3 cursor-pointer rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : files.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900/40">
          {isSheet ? (
            <GoogleSheetsIcon className="mb-3 size-10 opacity-80" />
          ) : (
            <GoogleDocsIcon className="mb-3 size-10 opacity-80" />
          )}
          <p className="font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
            No {nounPlural.toLowerCase()} match your current filters
          </p>
          <p className="mt-1 max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
            {quickView === "favourites"
              ? `Star your important ${nounPlural.toLowerCase()} to keep them pinned here.`
              : quickView === "recent"
                ? `Open any ${nounSingular.toLowerCase()} from SCOT ERP to track recently accessed files here.`
                : `Try clearing your search or label filters, or refresh to pull the latest files from your Google Drive.`}
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {files.map((file) => (
            <div
              key={file.googleFileId}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openOriginalFile(file)}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl",
                        isSheet
                          ? "bg-emerald-50 dark:bg-emerald-950/50"
                          : "bg-blue-50 dark:bg-blue-950/50",
                      )}
                    >
                      {isSheet ? (
                        <GoogleSheetsIcon className="size-6" />
                      ) : (
                        <GoogleDocsIcon className="size-6" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-sans text-sm font-semibold text-slate-900 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                        {file.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            file.isOwnedByMe
                              ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
                          )}
                        >
                          {file.sharingStatus}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {nounSingular}
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={
                      file.isFavourite ? "Remove favourite" : "Add to favourites"
                    }
                    onClick={() => onToggleFavourite(file)}
                    className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-amber-50 hover:text-amber-500 dark:hover:bg-amber-950/40"
                  >
                    <Star
                      className={cn(
                        "size-4",
                        file.isFavourite && "fill-amber-400 text-amber-500",
                      )}
                    />
                  </button>
                </div>

                {/* Metadata */}
                <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <p className="flex items-center gap-1.5 truncate">
                    {file.isOwnedByMe ? (
                      <User className="size-3.5 shrink-0 text-slate-400" />
                    ) : (
                      <Users className="size-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate">Owner: {file.ownerName}</span>
                  </p>
                  <p className="flex items-center gap-1.5 truncate">
                    <Clock className="size-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      Updated {formatWorkspaceDateTime(file.modifiedTime)}
                      {file.lastModifiedByName
                        ? ` by ${file.lastModifiedByName}`
                        : ""}
                    </span>
                  </p>
                </div>

                {/* Labels */}
                {file.labels.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {file.labels.map((label) => (
                      <span
                        key={label.id}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: label.color }}
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Card Footer Actions */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openTagDialog(file)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Tag className="size-3.5" />
                  Labels
                </button>
                <button
                  type="button"
                  onClick={() => openOriginalFile(file)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                    isSheet
                      ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300",
                  )}
                >
                  Open in Google
                  <ExternalLink className="size-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List View */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {files.map((file) => (
              <div
                key={file.googleFileId}
                className="flex flex-col gap-3 p-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-lg",
                      isSheet
                        ? "bg-emerald-50 dark:bg-emerald-950/50"
                        : "bg-blue-50 dark:bg-blue-950/50",
                    )}
                  >
                    {isSheet ? (
                      <GoogleSheetsIcon className="size-5" />
                    ) : (
                      <GoogleDocsIcon className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openOriginalFile(file)}
                      className="block max-w-full cursor-pointer truncate text-left font-sans text-sm font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-300"
                    >
                      {file.name}
                    </button>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {file.sharingStatus} · Owner: {file.ownerName} · Updated{" "}
                      {formatWorkspaceDateTime(file.modifiedTime)}
                      {file.lastModifiedByName
                        ? ` by ${file.lastModifiedByName}`
                        : ""}
                    </p>
                    {file.labels.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {file.labels.map((label) => (
                          <span
                            key={label.id}
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                            style={{ backgroundColor: label.color }}
                          >
                            {label.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={file.isFavourite ? "Unstar" : "Star"}
                    onClick={() => onToggleFavourite(file)}
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-amber-50 hover:text-amber-500 dark:hover:bg-amber-950/40"
                  >
                    <Star
                      className={cn(
                        "size-4",
                        file.isFavourite && "fill-amber-400 text-amber-500",
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => openTagDialog(file)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Tag className="size-3.5" />
                    Labels
                  </button>
                  <button
                    type="button"
                    onClick={() => openOriginalFile(file)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                  >
                    Open
                    <ExternalLink className="size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assign Labels Dialog */}
      <Dialog
        open={Boolean(taggingFile)}
        onOpenChange={(open) => !open && setTaggingFile(null)}
      >
        <DialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle>Organize with Labels</DialogTitle>
            <DialogDescription className="truncate">
              {taggingFile?.name}
            </DialogDescription>
          </DialogHeader>

          {labels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-700">
              <p>You don&apos;t have any custom labels yet.</p>
              <button
                type="button"
                onClick={() => {
                  setTaggingFile(null);
                  onOpenLabelsManager();
                }}
                className="mt-2.5 cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Create Labels
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 py-2">
              {labels.map((label) => {
                const selected = draftLabelIds.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => toggleDraftLabel(label.id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      selected
                        ? "border-transparent text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200",
                    )}
                    style={selected ? { backgroundColor: label.color } : undefined}
                  >
                    {!selected && (
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: label.color }}
                      />
                    )}
                    {label.name}
                  </button>
                );
              })}
            </div>
          )}

          {tagError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {tagError}
            </p>
          )}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setTaggingFile(null)}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingTags || labels.length === 0}
              onClick={() => void saveTags()}
              className="h-9 cursor-pointer rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingTags ? "Saving..." : "Save Labels"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
