import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
} from "@/lib/api";

export type WorkspaceResourceType = "SHEET" | "DOC";
export type WorkspaceCalendarSource =
  | "GOOGLE_CLASSROOM"
  | "GOOGLE_MEET"
  | "GOOGLE_CALENDAR";
export type WorkspaceSyncScope = "CLASSROOM" | "MEET" | "CALENDAR" | "ALL";

export type WorkspaceConnectionStatus = {
  configured: boolean;
  allowedDomain: string | null;
  redirectUri: string;
  connected: boolean;
  status: "CONNECTED" | "EXPIRED" | "REVOKED" | "ERROR" | "DISCONNECTED";
  googleEmail: string | null;
  googleName: string | null;
  avatarUrl: string | null;
  grantedScopes: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
};

export type WorkspaceLabel = {
  id: string;
  name: string;
  color: string;
  resourceCount?: number;
};

export type WorkspaceFileItem = {
  googleFileId: string;
  type: WorkspaceResourceType;
  name: string;
  mimeType: string;
  webViewLink: string;
  iconLink: string | null;
  ownerName: string;
  ownerEmail: string | null;
  isOwnedByMe: boolean;
  shared: boolean;
  sharingStatus: "Owned by me" | "Shared with me" | "Shared by me";
  modifiedTime: string;
  lastModifiedByName: string | null;
  lastModifiedByEmail: string | null;
  isFavourite: boolean;
  lastAccessedAt: string | null;
  accessCount: number;
  labels: WorkspaceLabel[];
};

export type WorkspaceFilesResponse = {
  files: WorkspaceFileItem[];
  totalAvailable: number;
  permissionNotice: string | null;
};

export type ClassroomPerson = {
  name: string;
  email: string | null;
  photoUrl: string | null;
};

export type ClassroomCourse = {
  id: string;
  name: string;
  section: string | null;
  descriptionHeading: string | null;
  description: string | null;
  room: string | null;
  enrollmentCode: string | null;
  courseState: string;
  alternateLink: string;
  ownerId: string | null;
  role: "TEACHER" | "STUDENT" | "MEMBER";
  teachers: ClassroomPerson[];
  upcomingCount: number;
};

export type ClassroomActivity = {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string | null;
  workType: string;
  state: string;
  dueAt: string | null;
  creationTime: string | null;
  alternateLink: string;
  maxPoints: number | null;
  status: "UPCOMING" | "DUE_TODAY" | "PAST_DUE" | "NO_DUE_DATE";
};

export type ClassroomAnnouncement = {
  id: string;
  courseId: string;
  text: string;
  creationTime: string;
  updateTime: string;
  alternateLink: string;
};

export type ClassroomOverviewResponse = {
  courses: ClassroomCourse[];
  activities: ClassroomActivity[];
  permissionNotice: string | null;
};

export type ClassroomCourseDetail = {
  course: ClassroomCourse;
  teachers: ClassroomPerson[];
  students: ClassroomPerson[];
  rosterRestricted: boolean;
  activities: ClassroomActivity[];
  announcements: ClassroomAnnouncement[];
};

export type MeetingParticipant = {
  email: string;
  displayName?: string | null;
  responseStatus?: string | null;
  organizer?: boolean;
};

export type WorkspaceMeeting = {
  id: string;
  googleEventId: string;
  title: string;
  description: string | null;
  notes: string | null;
  startAt: string;
  endAt: string;
  meetUrl: string | null;
  htmlLink: string | null;
  organizerEmail: string | null;
  organizerName: string | null;
  isOrganizer: boolean;
  participants: MeetingParticipant[];
  status: "SCHEDULED" | "CANCELLED";
  displayStatus: "Upcoming" | "In Progress" | "Past Meeting" | "Cancelled";
  isPast: boolean;
};

export type WorkspaceMeetingsResponse = {
  upcoming: WorkspaceMeeting[];
  past: WorkspaceMeeting[];
  permissionNotice: string | null;
};

export type WorkspaceCalendarEvent = {
  id: string;
  sourceType: WorkspaceCalendarSource;
  externalId: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  categoryColor: string | null;
  externalUrl: string | null;
  courseName: string | null;
  organizerEmail: string | null;
  participants: MeetingParticipant[];
  status: string;
};

export type WorkspaceCalendarEventsResponse = {
  connected: boolean;
  lastSyncedAt: string | null;
  events: WorkspaceCalendarEvent[];
};

export type WorkspaceSummary = {
  connection: WorkspaceConnectionStatus;
  counts: {
    sheets: number;
    docs: number;
    favourites: number;
    labels: number;
    courses: number;
    upcomingDeadlines: number;
    upcomingMeetings: number;
    pastMeetings: number;
  };
  warnings: string[];
};

export type WorkspaceSearchResponse = {
  query: string;
  sheets: WorkspaceFileItem[];
  docs: WorkspaceFileItem[];
  courses: ClassroomCourse[];
  activities: ClassroomActivity[];
  meetings: WorkspaceMeeting[];
};

export type WorkspaceFileFilterParams = {
  type: WorkspaceResourceType;
  ownership?: "all" | "owned" | "shared";
  q?: string;
  owner?: string;
  labelId?: string;
  favourite?: boolean;
  recent?: boolean;
  modifiedRange?: "7d" | "30d" | "90d" | "all";
  sortBy?: "modifiedTime" | "name" | "owner" | "lastAccessedAt";
  sortDir?: "asc" | "desc";
  refresh?: boolean;
};

export const WORKSPACE_LABEL_COLORS = [
  "#2563eb",
  "#059669",
  "#7c3aed",
  "#0891b2",
  "#d97706",
  "#dc2626",
  "#4f46e5",
  "#db2777",
  "#475569",
] as const;

export function getWorkspaceStatus() {
  return apiGet<WorkspaceConnectionStatus>("/workspace/google/status");
}

export function connectGoogleWorkspace(returnPath = "/workspace") {
  return apiPost<{ authUrl: string }>("/workspace/google/connect", { returnPath });
}

export function disconnectGoogleWorkspace() {
  return apiPost<{ disconnected: true }>("/workspace/google/disconnect", {});
}

export function syncWorkspace(scope: WorkspaceSyncScope = "ALL") {
  return apiPost<{
    synced: boolean;
    itemsSynced: number;
    warnings: string[];
    lastSyncedAt: string;
  }>("/workspace/sync", { scope });
}

export function getWorkspaceSummary() {
  return apiGet<WorkspaceSummary>("/workspace/summary");
}

export function searchWorkspace(q: string) {
  return apiGet<WorkspaceSearchResponse>(
    `/workspace/search?q=${encodeURIComponent(q)}`,
  );
}

export function listWorkspaceFiles(params: WorkspaceFileFilterParams) {
  const qs = new URLSearchParams({ type: params.type });
  if (params.ownership && params.ownership !== "all") {
    qs.set("ownership", params.ownership);
  }
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.owner?.trim()) qs.set("owner", params.owner.trim());
  if (params.labelId) qs.set("labelId", params.labelId);
  if (params.favourite) qs.set("favourite", "true");
  if (params.recent) qs.set("recent", "true");
  if (params.modifiedRange && params.modifiedRange !== "all") {
    qs.set("modifiedRange", params.modifiedRange);
  }
  if (params.sortBy) qs.set("sortBy", params.sortBy);
  if (params.sortDir) qs.set("sortDir", params.sortDir);
  if (params.refresh) qs.set("refresh", "1");
  return apiGet<WorkspaceFilesResponse>(`/workspace/files?${qs.toString()}`);
}

export function toggleWorkspaceFileFavourite(
  googleFileId: string,
  payload: {
    resourceType: WorkspaceResourceType;
    isFavourite: boolean;
    cachedTitle?: string;
    webViewLink?: string;
  },
) {
  return apiPatch<{ googleFileId: string; isFavourite: boolean }>(
    `/workspace/files/${encodeURIComponent(googleFileId)}/favourite`,
    payload,
  );
}

export function setWorkspaceFileLabels(
  googleFileId: string,
  payload: {
    resourceType: WorkspaceResourceType;
    labelIds: string[];
    cachedTitle?: string;
    webViewLink?: string;
  },
) {
  return apiPut<{ googleFileId: string; labels: WorkspaceLabel[] }>(
    `/workspace/files/${encodeURIComponent(googleFileId)}/labels`,
    payload,
  );
}

export function recordWorkspaceFileAccess(
  googleFileId: string,
  payload: {
    resourceType: WorkspaceResourceType;
    cachedTitle?: string;
    webViewLink?: string;
  },
) {
  return apiPost<{
    googleFileId: string;
    lastAccessedAt: string;
    accessCount: number;
  }>(`/workspace/files/${encodeURIComponent(googleFileId)}/access`, payload);
}

export function listWorkspaceLabels() {
  return apiGet<WorkspaceLabel[]>("/workspace/labels");
}

export function seedStarterWorkspaceLabels() {
  return apiPost<WorkspaceLabel[]>("/workspace/labels/starters", {});
}

export function createWorkspaceLabel(payload: { name: string; color: string }) {
  return apiPost<WorkspaceLabel>("/workspace/labels", payload);
}

export function updateWorkspaceLabel(
  id: string,
  payload: { name?: string; color?: string },
) {
  return apiPatch<WorkspaceLabel>(
    `/workspace/labels/${encodeURIComponent(id)}`,
    payload,
  );
}

export function deleteWorkspaceLabel(id: string) {
  return apiDelete<{ deleted: true }>(
    `/workspace/labels/${encodeURIComponent(id)}`,
  );
}

export function getWorkspaceClassroom() {
  return apiGet<ClassroomOverviewResponse>("/workspace/classroom");
}

export function getClassroomCourseDetail(courseId: string) {
  return apiGet<ClassroomCourseDetail>(
    `/workspace/classroom/courses/${encodeURIComponent(courseId)}`,
  );
}

export function listWorkspaceMeetings(refresh = false) {
  return apiGet<WorkspaceMeetingsResponse>(
    `/workspace/meetings${refresh ? "?refresh=1" : ""}`,
  );
}

export function createWorkspaceMeeting(payload: {
  title: string;
  description?: string;
  notes?: string;
  date: string;
  startTime: string;
  endTime: string;
  participants?: string[];
}) {
  return apiPost<WorkspaceMeeting>("/workspace/meetings", payload);
}

export function updateWorkspaceMeeting(
  id: string,
  payload: {
    title?: string;
    description?: string;
    notes?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    participants?: string[];
  },
) {
  return apiPatch<WorkspaceMeeting>(
    `/workspace/meetings/${encodeURIComponent(id)}`,
    payload,
  );
}

export function cancelWorkspaceMeeting(id: string) {
  return apiDelete<{ cancelled: true; id: string }>(
    `/workspace/meetings/${encodeURIComponent(id)}`,
  );
}

export function getWorkspaceCalendarEvents(from: string, to: string) {
  return apiGet<WorkspaceCalendarEventsResponse>(
    `/workspace/calendar-events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
}

export function formatWorkspaceDateTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatWorkspaceDate(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-LK", {
    timeZone: "Asia/Colombo",
    dateStyle: "medium",
  });
}

export function formatWorkspaceTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleTimeString("en-LK", {
    timeZone: "Asia/Colombo",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function colomboDateKeyFromIso(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const shifted = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function colomboTimeHHMMFromIso(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "09:00";
  const shifted = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(11, 16);
}
