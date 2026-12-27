"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cancelWorkspaceMeeting,
  connectGoogleWorkspace,
  createWorkspaceLabel,
  createWorkspaceMeeting,
  deleteWorkspaceLabel,
  disconnectGoogleWorkspace,
  getClassroomCourseDetail,
  getWorkspaceCalendarEvents,
  getWorkspaceClassroom,
  getWorkspaceStatus,
  getWorkspaceSummary,
  listWorkspaceFiles,
  listWorkspaceLabels,
  listWorkspaceMeetings,
  recordWorkspaceFileAccess,
  searchWorkspace,
  seedStarterWorkspaceLabels,
  setWorkspaceFileLabels,
  syncWorkspace,
  toggleWorkspaceFileFavourite,
  updateWorkspaceLabel,
  updateWorkspaceMeeting,
  type WorkspaceFileFilterParams,
  type WorkspaceResourceType,
  type WorkspaceSyncScope,
} from "@/lib/workspace";

export function workspaceQueryKeys(userId: string | null) {
  const key = userId ?? "anon";
  return {
    all: ["workspace", key] as const,
    status: ["workspace", key, "status"] as const,
    summary: ["workspace", key, "summary"] as const,
    labels: ["workspace", key, "labels"] as const,
    files: (params: WorkspaceFileFilterParams) =>
      ["workspace", key, "files", params] as const,
    classroom: ["workspace", key, "classroom"] as const,
    courseDetail: (courseId: string) =>
      ["workspace", key, "classroom", "course", courseId] as const,
    meetings: ["workspace", key, "meetings"] as const,
    calendar: (from: string, to: string) =>
      ["workspace", key, "calendar", from, to] as const,
    search: (q: string) => ["workspace", key, "search", q] as const,
  };
}

export function useWorkspaceStatus(userId: string | null) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).status,
    queryFn: () => getWorkspaceStatus(),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useWorkspaceSummary(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).summary,
    queryFn: () => getWorkspaceSummary(),
    enabled: Boolean(userId) && enabled,
    staleTime: 45_000,
  });
}

export function useWorkspaceLabels(userId: string | null) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).labels,
    queryFn: () => listWorkspaceLabels(),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useWorkspaceFiles(
  userId: string | null,
  params: WorkspaceFileFilterParams,
  enabled = true,
) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).files(params),
    queryFn: () => listWorkspaceFiles(params),
    enabled: Boolean(userId) && enabled,
    staleTime: 45_000,
  });
}

export function useWorkspaceClassroom(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).classroom,
    queryFn: () => getWorkspaceClassroom(),
    enabled: Boolean(userId) && enabled,
    staleTime: 60_000,
  });
}

export function useClassroomCourseDetail(
  userId: string | null,
  courseId: string | null,
) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).courseDetail(courseId ?? ""),
    queryFn: () => getClassroomCourseDetail(courseId!),
    enabled: Boolean(userId && courseId),
    staleTime: 60_000,
  });
}

export function useWorkspaceMeetings(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).meetings,
    queryFn: () => listWorkspaceMeetings(false),
    enabled: Boolean(userId) && enabled,
    staleTime: 45_000,
  });
}

export function useWorkspaceCalendarEvents(
  userId: string | null,
  from: string,
  to: string,
) {
  return useQuery({
    queryKey: workspaceQueryKeys(userId).calendar(from, to),
    queryFn: () => getWorkspaceCalendarEvents(from, to),
    enabled: Boolean(userId && from && to),
    staleTime: 60_000,
  });
}

export function useWorkspaceSearch(
  userId: string | null,
  query: string,
  enabled = true,
) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: workspaceQueryKeys(userId).search(trimmed),
    queryFn: () => searchWorkspace(trimmed),
    enabled: Boolean(userId) && enabled && trimmed.length >= 2,
    staleTime: 30_000,
  });
}

export function useWorkspaceMutations(userId: string | null) {
  const queryClient = useQueryClient();
  const keys = workspaceQueryKeys(userId);

  const invalidateAll = () =>
    queryClient.invalidateQueries({ queryKey: keys.all });

  const connect = useMutation({
    mutationFn: (returnPath?: string) => connectGoogleWorkspace(returnPath),
  });

  const disconnect = useMutation({
    mutationFn: () => disconnectGoogleWorkspace(),
    onSuccess: () => invalidateAll(),
  });

  const sync = useMutation({
    mutationFn: (scope: WorkspaceSyncScope = "ALL") => syncWorkspace(scope),
    onSuccess: () => invalidateAll(),
  });

  const createLabel = useMutation({
    mutationFn: (payload: { name: string; color: string }) =>
      createWorkspaceLabel(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.labels });
      void queryClient.invalidateQueries({ queryKey: keys.summary });
    },
  });

  const seedStarters = useMutation({
    mutationFn: () => seedStarterWorkspaceLabels(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.labels });
      void queryClient.invalidateQueries({ queryKey: keys.summary });
    },
  });

  const updateLabel = useMutation({
    mutationFn: ({
      id,
      name,
      color,
    }: {
      id: string;
      name?: string;
      color?: string;
    }) => updateWorkspaceLabel(id, { name, color }),
    onSuccess: () => invalidateAll(),
  });

  const deleteLabel = useMutation({
    mutationFn: (id: string) => deleteWorkspaceLabel(id),
    onSuccess: () => invalidateAll(),
  });

  const toggleFavourite = useMutation({
    mutationFn: ({
      googleFileId,
      resourceType,
      isFavourite,
      cachedTitle,
      webViewLink,
    }: {
      googleFileId: string;
      resourceType: WorkspaceResourceType;
      isFavourite: boolean;
      cachedTitle?: string;
      webViewLink?: string;
    }) =>
      toggleWorkspaceFileFavourite(googleFileId, {
        resourceType,
        isFavourite,
        cachedTitle,
        webViewLink,
      }),
    onSuccess: () => invalidateAll(),
  });

  const setFileLabels = useMutation({
    mutationFn: ({
      googleFileId,
      resourceType,
      labelIds,
      cachedTitle,
      webViewLink,
    }: {
      googleFileId: string;
      resourceType: WorkspaceResourceType;
      labelIds: string[];
      cachedTitle?: string;
      webViewLink?: string;
    }) =>
      setWorkspaceFileLabels(googleFileId, {
        resourceType,
        labelIds,
        cachedTitle,
        webViewLink,
      }),
    onSuccess: () => invalidateAll(),
  });

  const recordAccess = useMutation({
    mutationFn: ({
      googleFileId,
      resourceType,
      cachedTitle,
      webViewLink,
    }: {
      googleFileId: string;
      resourceType: WorkspaceResourceType;
      cachedTitle?: string;
      webViewLink?: string;
    }) =>
      recordWorkspaceFileAccess(googleFileId, {
        resourceType,
        cachedTitle,
        webViewLink,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all });
    },
  });

  const createMeeting = useMutation({
    mutationFn: createWorkspaceMeeting,
    onSuccess: () => invalidateAll(),
  });

  const updateMeeting = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof updateWorkspaceMeeting>[1];
    }) => updateWorkspaceMeeting(id, payload),
    onSuccess: () => invalidateAll(),
  });

  const cancelMeeting = useMutation({
    mutationFn: (id: string) => cancelWorkspaceMeeting(id),
    onSuccess: () => invalidateAll(),
  });

  return {
    connect,
    disconnect,
    sync,
    createLabel,
    seedStarters,
    updateLabel,
    deleteLabel,
    toggleFavourite,
    setFileLabels,
    recordAccess,
    createMeeting,
    updateMeeting,
    cancelMeeting,
  };
}
