import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { WorkspaceCalendarSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  GoogleApiError,
  WorkspaceGoogleClientService,
} from './workspace-google-client.service';
import type {
  ClassroomActivityItem,
  ClassroomAnnouncementItem,
  ClassroomCourseDetailResponse,
  ClassroomCourseItem,
} from './workspace.types';

const CLASSROOM_BASE = 'https://classroom.googleapis.com/v1';
const CLASSROOM_CACHE_TTL_MS = 60_000;
const MAX_CLASSROOM_CACHE_ENTRIES = 300;

type RawCourse = {
  id?: string;
  name?: string;
  section?: string;
  descriptionHeading?: string;
  description?: string;
  room?: string;
  enrollmentCode?: string;
  courseState?: string;
  alternateLink?: string;
  ownerId?: string;
};

type RawCourseWork = {
  id?: string;
  courseId?: string;
  title?: string;
  description?: string;
  workType?: string;
  state?: string;
  alternateLink?: string;
  creationTime?: string;
  maxPoints?: number;
  dueDate?: { year?: number; month?: number; day?: number };
  dueTime?: { hours?: number; minutes?: number };
};

type RawAnnouncement = {
  id?: string;
  courseId?: string;
  text?: string;
  creationTime?: string;
  updateTime?: string;
  alternateLink?: string;
};

type RawRosterPerson = {
  userId?: string;
  profile?: {
    name?: { fullName?: string };
    emailAddress?: string;
    photoUrl?: string;
  };
};

function parseClassroomDueDate(work: RawCourseWork): Date | null {
  const d = work.dueDate;
  if (!d || !d.year || !d.month || !d.day) return null;
  const hours = work.dueTime?.hours ?? 23;
  const minutes = work.dueTime?.minutes ?? 59;
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day, hours, minutes, 0));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function classifyDueStatus(dueAt: Date | null): ClassroomActivityItem['status'] {
  if (!dueAt) return 'NO_DUE_DATE';
  const now = Date.now();
  const diffMs = dueAt.getTime() - now;
  if (diffMs < 0) return 'PAST_DUE';
  if (diffMs <= 24 * 60 * 60 * 1000) return 'DUE_TODAY';
  return 'UPCOMING';
}

function mapRosterPerson(p: RawRosterPerson) {
  const photo = p.profile?.photoUrl ?? null;
  return {
    name:
      p.profile?.name?.fullName ??
      p.profile?.emailAddress ??
      'Classroom Member',
    email: p.profile?.emailAddress ?? null,
    photoUrl: photo && photo.startsWith('//') ? `https:${photo}` : photo,
  };
}

@Injectable()
export class WorkspaceClassroomService {
  private readonly logger = new Logger(WorkspaceClassroomService.name);
  private readonly cache = new Map<
    string,
    {
      expiresAt: number;
      value: {
        courses: ClassroomCourseItem[];
        activities: ClassroomActivityItem[];
        permissionNotice: string | null;
      };
    }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly googleClient: WorkspaceGoogleClientService,
  ) {}

  invalidateUserCache(userId: string): void {
    this.cache.delete(userId);
  }

  async listCoursesAndActivities(
    userId: string,
    refresh = false,
  ): Promise<{
    courses: ClassroomCourseItem[];
    activities: ClassroomActivityItem[];
    permissionNotice: string | null;
  }> {
    const cached = this.cache.get(userId);
    if (!refresh && cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    let rawCourses: RawCourse[] = [];
    let teacherCourseIds = new Set<string>();
    let studentCourseIds = new Set<string>();

    try {
      const [allRes, teacherRes, studentRes] = await Promise.all([
        this.googleClient.request<{ courses?: RawCourse[] }>(
          userId,
          `${CLASSROOM_BASE}/courses?courseStates=ACTIVE&pageSize=50`,
        ),
        this.googleClient
          .request<{ courses?: RawCourse[] }>(
            userId,
            `${CLASSROOM_BASE}/courses?teacherId=me&courseStates=ACTIVE&pageSize=50`,
          )
          .catch(() => ({ courses: [] })),
        this.googleClient
          .request<{ courses?: RawCourse[] }>(
            userId,
            `${CLASSROOM_BASE}/courses?studentId=me&courseStates=ACTIVE&pageSize=50`,
          )
          .catch(() => ({ courses: [] })),
      ]);

      rawCourses = (allRes.courses ?? []).filter((c) => Boolean(c.id && c.name));
      teacherCourseIds = new Set(
        (teacherRes.courses ?? []).map((c) => c.id).filter(Boolean) as string[],
      );
      studentCourseIds = new Set(
        (studentRes.courses ?? []).map((c) => c.id).filter(Boolean) as string[],
      );
    } catch (err) {
      if (err instanceof GoogleApiError && (err.isPermissionError || err.isNotFound)) {
        this.logger.warn(
          `Classroom unavailable for user ${userId}: ${err.message}`,
        );
        return {
          courses: [],
          activities: [],
          permissionNotice:
            'Google Classroom is either not enabled for your account or Classroom permissions were not approved. Your Google Sheets, Docs, and Meet tools remain fully available.',
        };
      }
      throw err;
    }

    const activities: ClassroomActivityItem[] = [];
    const upcomingCountByCourse = new Map<string, number>();
    const teachersByCourse = new Map<
      string,
      Array<{ name: string; email: string | null; photoUrl: string | null }>
    >();

    // Fetch coursework & teachers in bounded batches of 4 to stay well within Google quotas.
    const batchSize = 4;
    for (let i = 0; i < rawCourses.length; i += batchSize) {
      const slice = rawCourses.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (course) => {
          const courseId = course.id!;
          const [workRes, teachersRes] = await Promise.all([
            this.googleClient
              .request<{ courseWork?: RawCourseWork[] }>(
                userId,
                `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/courseWork?courseWorkStates=PUBLISHED&pageSize=30`,
              )
              .catch((e) => {
                if (e instanceof GoogleApiError && (e.isPermissionError || e.isNotFound)) {
                  return { courseWork: [] };
                }
                throw e;
              }),
            this.googleClient
              .request<{ teachers?: RawRosterPerson[] }>(
                userId,
                `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/teachers?pageSize=10`,
              )
              .catch(() => ({ teachers: [] })),
          ]);

          teachersByCourse.set(
            courseId,
            (teachersRes.teachers ?? []).map(mapRosterPerson),
          );

          let upcomingCount = 0;
          for (const work of workRes.courseWork ?? []) {
            if (!work.id || !work.title) continue;
            const dueAt = parseClassroomDueDate(work);
            const status = classifyDueStatus(dueAt);
            if (status === 'UPCOMING' || status === 'DUE_TODAY') {
              upcomingCount += 1;
            }
            activities.push({
              id: work.id,
              courseId,
              courseName: course.name ?? 'Course',
              title: work.title,
              description: work.description ?? null,
              workType: work.workType ?? 'ASSIGNMENT',
              state: work.state ?? 'PUBLISHED',
              dueAt: dueAt?.toISOString() ?? null,
              creationTime: work.creationTime ?? null,
              alternateLink:
                work.alternateLink ??
                course.alternateLink ??
                'https://classroom.google.com',
              maxPoints:
                typeof work.maxPoints === 'number' ? work.maxPoints : null,
              status,
            });
          }
          upcomingCountByCourse.set(courseId, upcomingCount);
        }),
      );
    }

    activities.sort((a, b) => {
      if (a.dueAt && b.dueAt) return a.dueAt.localeCompare(b.dueAt);
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return (b.creationTime ?? '').localeCompare(a.creationTime ?? '');
    });

    const courses: ClassroomCourseItem[] = rawCourses.map((course) => {
      const id = course.id!;
      const role: ClassroomCourseItem['role'] = teacherCourseIds.has(id)
        ? 'TEACHER'
        : studentCourseIds.has(id)
          ? 'STUDENT'
          : 'MEMBER';
      return {
        id,
        name: course.name ?? 'Untitled Course',
        section: course.section ?? null,
        descriptionHeading: course.descriptionHeading ?? null,
        description: course.description ?? null,
        room: course.room ?? null,
        enrollmentCode: course.enrollmentCode ?? null,
        courseState: course.courseState ?? 'ACTIVE',
        alternateLink: course.alternateLink ?? 'https://classroom.google.com',
        ownerId: course.ownerId ?? null,
        role,
        teachers: teachersByCourse.get(id) ?? [],
        upcomingCount: upcomingCountByCourse.get(id) ?? 0,
      };
    });

    const result = { courses, activities, permissionNotice: null };
    if (this.cache.size >= MAX_CLASSROOM_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(userId, {
      expiresAt: Date.now() + CLASSROOM_CACHE_TTL_MS,
      value: result,
    });
    return result;
  }

  async getCourseDetail(
    userId: string,
    courseId: string,
  ): Promise<ClassroomCourseDetailResponse> {
    let rawCourse: RawCourse;
    try {
      rawCourse = await this.googleClient.request<RawCourse>(
        userId,
        `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}`,
      );
    } catch (err) {
      if (err instanceof GoogleApiError && err.isNotFound) {
        throw new NotFoundException('Classroom course not found.');
      }
      throw err;
    }

    let rosterRestricted = false;
    const [workRes, annRes, teachersRes, studentsRes] = await Promise.all([
      this.googleClient
        .request<{ courseWork?: RawCourseWork[] }>(
          userId,
          `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/courseWork?courseWorkStates=PUBLISHED&pageSize=40`,
        )
        .catch(() => ({ courseWork: [] })),
      this.googleClient
        .request<{ announcements?: RawAnnouncement[] }>(
          userId,
          `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/announcements?announcementStates=PUBLISHED&pageSize=20`,
        )
        .catch(() => ({ announcements: [] })),
      this.googleClient
        .request<{ teachers?: RawRosterPerson[] }>(
          userId,
          `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/teachers?pageSize=25`,
        )
        .catch(() => ({ teachers: [] })),
      this.googleClient
        .request<{ students?: RawRosterPerson[] }>(
          userId,
          `${CLASSROOM_BASE}/courses/${encodeURIComponent(courseId)}/students?pageSize=50`,
        )
        .catch((err) => {
          if (err instanceof GoogleApiError && err.isPermissionError) {
            rosterRestricted = true;
          }
          return { students: [] };
        }),
    ]);

    const teachers = (teachersRes.teachers ?? []).map(mapRosterPerson);
    const students = (studentsRes.students ?? []).map(mapRosterPerson);

    const activities: ClassroomActivityItem[] = (workRes.courseWork ?? [])
      .filter((w) => Boolean(w.id && w.title))
      .map((work) => {
        const dueAt = parseClassroomDueDate(work);
        return {
          id: work.id!,
          courseId,
          courseName: rawCourse.name ?? 'Course',
          title: work.title!,
          description: work.description ?? null,
          workType: work.workType ?? 'ASSIGNMENT',
          state: work.state ?? 'PUBLISHED',
          dueAt: dueAt?.toISOString() ?? null,
          creationTime: work.creationTime ?? null,
          alternateLink:
            work.alternateLink ??
            rawCourse.alternateLink ??
            'https://classroom.google.com',
          maxPoints: typeof work.maxPoints === 'number' ? work.maxPoints : null,
          status: classifyDueStatus(dueAt),
        };
      });

    const announcements: ClassroomAnnouncementItem[] = (
      annRes.announcements ?? []
    )
      .filter((a) => Boolean(a.id && a.text))
      .map((a) => ({
        id: a.id!,
        courseId,
        text: a.text!,
        creationTime: a.creationTime ?? new Date().toISOString(),
        updateTime: a.updateTime ?? a.creationTime ?? new Date().toISOString(),
        alternateLink:
          a.alternateLink ??
          rawCourse.alternateLink ??
          'https://classroom.google.com',
      }));

    const cachedOverview = this.cache.get(userId)?.value;
    const matchedCached = cachedOverview?.courses.find(
      (c) => c.id === (rawCourse.id ?? courseId),
    );
    const inferredRole: ClassroomCourseItem['role'] =
      matchedCached?.role ?? (rosterRestricted ? 'STUDENT' : 'TEACHER');

    const course: ClassroomCourseItem = {
      id: rawCourse.id ?? courseId,
      name: rawCourse.name ?? 'Untitled Course',
      section: rawCourse.section ?? null,
      descriptionHeading: rawCourse.descriptionHeading ?? null,
      description: rawCourse.description ?? null,
      room: rawCourse.room ?? null,
      enrollmentCode: rawCourse.enrollmentCode ?? null,
      courseState: rawCourse.courseState ?? 'ACTIVE',
      alternateLink: rawCourse.alternateLink ?? 'https://classroom.google.com',
      ownerId: rawCourse.ownerId ?? null,
      role: inferredRole,
      teachers,
      upcomingCount: activities.filter(
        (a) => a.status === 'UPCOMING' || a.status === 'DUE_TODAY',
      ).length,
    };

    return {
      course,
      teachers,
      students,
      rosterRestricted,
      activities,
      announcements,
    };
  }

  /**
   * Synchronizes Classroom assignment deadlines into WorkspaceCalendarEvent
   * using deterministic externalId (`${courseId}:${workId}`) to guarantee zero duplicates.
   */
  async syncToCalendar(userId: string): Promise<{
    synced: number;
    permissionNotice: string | null;
  }> {
    const { activities, permissionNotice } =
      await this.listCoursesAndActivities(userId, true);
    if (permissionNotice) {
      return { synced: 0, permissionNotice };
    }

    const withDueDate = activities.filter((a) => Boolean(a.dueAt));
    const activeExternalIds: string[] = [];
    const now = new Date();

    for (const item of withDueDate) {
      const externalId = `${item.courseId}:${item.id}`;
      activeExternalIds.push(externalId);
      const dueDate = new Date(item.dueAt!);
      const startAt = new Date(dueDate.getTime() - 30 * 60 * 1000);

      await this.prisma.workspaceCalendarEvent.upsert({
        where: {
          userId_sourceType_externalId: {
            userId,
            sourceType: WorkspaceCalendarSource.GOOGLE_CLASSROOM,
            externalId,
          },
        },
        create: {
          userId,
          sourceType: WorkspaceCalendarSource.GOOGLE_CLASSROOM,
          externalId,
          externalSecondaryId: item.courseId,
          title: `${item.title} (${item.courseName})`,
          description: item.description,
          startAt,
          endAt: dueDate,
          allDay: false,
          categoryColor: '#2563eb',
          externalUrl: item.alternateLink,
          courseName: item.courseName,
          status: item.state,
          lastSyncedAt: now,
        },
        update: {
          title: `${item.title} (${item.courseName})`,
          description: item.description,
          startAt,
          endAt: dueDate,
          externalUrl: item.alternateLink,
          courseName: item.courseName,
          status: item.state,
          lastSyncedAt: now,
        },
      });
    }

    // Remove stale Classroom events that are no longer active/published.
    await this.prisma.workspaceCalendarEvent.deleteMany({
      where: {
        userId,
        sourceType: WorkspaceCalendarSource.GOOGLE_CLASSROOM,
        ...(activeExternalIds.length > 0
          ? { externalId: { notIn: activeExternalIds } }
          : {}),
      },
    });

    return { synced: withDueDate.length, permissionNotice: null };
  }
}
