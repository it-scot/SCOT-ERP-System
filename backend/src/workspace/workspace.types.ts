import type {
  GoogleConnectionStatus,
  WorkspaceCalendarSource,
  WorkspaceMeetingStatus,
  WorkspaceResourceType,
} from '@prisma/client';

export const GOOGLE_WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export const GOOGLE_MIME_TYPES = {
  SHEET: 'application/vnd.google-apps.spreadsheet',
  DOC: 'application/vnd.google-apps.document',
} as const;

export const STARTER_WORKSPACE_LABELS: Array<{ name: string; color: string }> =
  [
    { name: 'Academic', color: '#2563eb' },
    { name: 'Administration', color: '#7c3aed' },
    { name: 'Personal', color: '#0891b2' },
    { name: 'Department Reports', color: '#059669' },
    { name: 'Student Records', color: '#d97706' },
    { name: 'Finance', color: '#dc2626' },
    { name: 'Research', color: '#4f46e5' },
  ];

export type WorkspaceConnectionStatusResponse = {
  configured: boolean;
  allowedDomain: string | null;
  redirectUri: string;
  connected: boolean;
  status: GoogleConnectionStatus | 'DISCONNECTED';
  googleEmail: string | null;
  googleName: string | null;
  avatarUrl: string | null;
  grantedScopes: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
};

export type WorkspaceLabelItem = {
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
  sharingStatus: 'Owned by me' | 'Shared with me' | 'Shared by me';
  modifiedTime: string;
  lastModifiedByName: string | null;
  lastModifiedByEmail: string | null;
  isFavourite: boolean;
  lastAccessedAt: string | null;
  accessCount: number;
  labels: WorkspaceLabelItem[];
};

export type ClassroomCourseItem = {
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
  role: 'TEACHER' | 'STUDENT' | 'MEMBER';
  teachers: Array<{ name: string; email: string | null; photoUrl: string | null }>;
  upcomingCount: number;
};

export type ClassroomActivityItem = {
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
  status: 'UPCOMING' | 'DUE_TODAY' | 'PAST_DUE' | 'NO_DUE_DATE';
};

export type ClassroomAnnouncementItem = {
  id: string;
  courseId: string;
  text: string;
  creationTime: string;
  updateTime: string;
  alternateLink: string;
};

export type ClassroomCourseDetailResponse = {
  course: ClassroomCourseItem;
  teachers: Array<{ name: string; email: string | null; photoUrl: string | null }>;
  students: Array<{ name: string; email: string | null; photoUrl: string | null }>;
  rosterRestricted: boolean;
  activities: ClassroomActivityItem[];
  announcements: ClassroomAnnouncementItem[];
};

export type MeetingParticipant = {
  email: string;
  displayName?: string | null;
  responseStatus?: string | null;
  organizer?: boolean;
};

export type WorkspaceMeetingItem = {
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
  status: WorkspaceMeetingStatus;
  /** Derived strictly from endAt < now; never assumes meeting attendance. */
  displayStatus: 'Upcoming' | 'In Progress' | 'Past Meeting' | 'Cancelled';
  isPast: boolean;
};

export type WorkspaceCalendarEventItem = {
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

export type WorkspaceSummaryResponse = {
  connection: WorkspaceConnectionStatusResponse;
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
  courses: ClassroomCourseItem[];
  activities: ClassroomActivityItem[];
  meetings: WorkspaceMeetingItem[];
};
