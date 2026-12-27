import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  GoogleConnectionStatus,
  WorkspaceResourceType,
  WorkspaceSyncScope,
  WorkspaceSyncStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceClassroomService } from './workspace-classroom.service';
import { WorkspaceDriveService } from './workspace-drive.service';
import { WorkspaceMeetService } from './workspace-meet.service';
import { WorkspaceOAuthService } from './workspace-oauth.service';
import { WorkspaceOrgService } from './workspace-org.service';
import type {
  MeetingParticipant,
  WorkspaceCalendarEventItem,
  WorkspaceSearchResponse,
  WorkspaceSummaryResponse,
} from './workspace.types';

const AUTO_SYNC_STALE_MS = 15 * 60 * 1000;
const MANUAL_SYNC_COOLDOWN_MS = 10_000;
const MAX_CALENDAR_RANGE_DAYS = 400;

function parseStrictColomboDate(dateStr: unknown, endOfDay: boolean): Date {
  if (typeof dateStr !== 'string') {
    throw new BadRequestException('Invalid date format');
  }
  const dayPart = dateStr.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayPart);
  if (!match) {
    throw new BadRequestException(`Invalid date format: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException(`Invalid calendar date: ${dateStr}`);
  }
  return new Date(
    `${dayPart}T${endOfDay ? '23:59:59' : '00:00:00'}+05:30`,
  );
}

function parseParticipants(raw: unknown): MeetingParticipant[] {
  if (!Array.isArray(raw)) return [];
  const list: MeetingParticipant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.email !== 'string' || !rec.email) continue;
    list.push({
      email: rec.email,
      displayName: typeof rec.displayName === 'string' ? rec.displayName : null,
      responseStatus:
        typeof rec.responseStatus === 'string' ? rec.responseStatus : null,
      organizer: Boolean(rec.organizer),
    });
  }
  return list;
}

@Injectable()
export class WorkspaceCalendarService {
  private readonly logger = new Logger(WorkspaceCalendarService.name);
  private readonly activeSyncs = new Map<
    string,
    Promise<{
      synced: boolean;
      itemsSynced: number;
      warnings: string[];
      lastSyncedAt: string;
    }>
  >();
  private readonly lastManualSyncAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly oauth: WorkspaceOAuthService,
    private readonly drive: WorkspaceDriveService,
    private readonly org: WorkspaceOrgService,
    private readonly classroom: WorkspaceClassroomService,
    private readonly meet: WorkspaceMeetService,
  ) {}

  async syncWorkspace(
    userId: string,
    scope: WorkspaceSyncScope = WorkspaceSyncScope.ALL,
    manual = true,
  ): Promise<{
    synced: boolean;
    itemsSynced: number;
    warnings: string[];
    lastSyncedAt: string;
  }> {
    const inflight = this.activeSyncs.get(userId);
    if (inflight) {
      return inflight;
    }

    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
      select: { status: true, lastSyncedAt: true },
    });
    if (!connection || connection.status !== GoogleConnectionStatus.CONNECTED) {
      return {
        synced: false,
        itemsSynced: 0,
        warnings: ['Google account is not connected.'],
        lastSyncedAt:
          connection?.lastSyncedAt?.toISOString() ?? new Date().toISOString(),
      };
    }

    if (manual) {
      const prev = this.lastManualSyncAt.get(userId) ?? 0;
      if (Date.now() - prev < MANUAL_SYNC_COOLDOWN_MS) {
        return {
          synced: false,
          itemsSynced: 0,
          warnings: ['Workspace was just synced a few seconds ago.'],
          lastSyncedAt:
            connection.lastSyncedAt?.toISOString() ?? new Date().toISOString(),
        };
      }
      this.lastManualSyncAt.set(userId, Date.now());
    }

    const job = this.executeSyncWorkspace(userId, scope).finally(() => {
      this.activeSyncs.delete(userId);
    });
    this.activeSyncs.set(userId, job);
    return job;
  }

  private async executeSyncWorkspace(
    userId: string,
    scope: WorkspaceSyncScope,
  ): Promise<{
    synced: boolean;
    itemsSynced: number;
    warnings: string[];
    lastSyncedAt: string;
  }> {
    const log = await this.prisma.workspaceSyncLog.create({
      data: {
        userId,
        scope,
        status: WorkspaceSyncStatus.RUNNING,
      },
      select: { id: true },
    });

    const warnings: string[] = [];
    let totalItems = 0;
    let failedCount = 0;

    try {
      if (
        scope === WorkspaceSyncScope.ALL ||
        scope === WorkspaceSyncScope.CLASSROOM
      ) {
        try {
          const res = await this.classroom.syncToCalendar(userId);
          totalItems += res.synced;
          if (res.permissionNotice) warnings.push(res.permissionNotice);
        } catch (err) {
          failedCount += 1;
          warnings.push(
            `Google Classroom sync skipped: ${err instanceof Error ? err.message : 'unavailable'}`,
          );
        }
      }

      if (
        scope === WorkspaceSyncScope.ALL ||
        scope === WorkspaceSyncScope.MEET ||
        scope === WorkspaceSyncScope.CALENDAR
      ) {
        try {
          const res = await this.meet.syncFromGoogleCalendar(userId);
          totalItems += res.meetingsSynced + res.calendarEventsSynced;
          if (res.permissionNotice) warnings.push(res.permissionNotice);
        } catch (err) {
          failedCount += 1;
          warnings.push(
            `Google Meet / Calendar sync failed: ${err instanceof Error ? err.message : 'unavailable'}`,
          );
        }
      }

      if (scope === WorkspaceSyncScope.ALL) {
        this.drive.invalidateUserCache(userId);
        this.classroom.invalidateUserCache(userId);
      }

      const finishedAt = new Date();
      const status =
        failedCount === 0 && warnings.length === 0
          ? WorkspaceSyncStatus.SUCCESS
          : failedCount > 0 && totalItems === 0
            ? WorkspaceSyncStatus.FAILED
            : WorkspaceSyncStatus.PARTIAL;

      if (status === WorkspaceSyncStatus.FAILED) {
        await this.prisma.workspaceSyncLog.update({
          where: { id: log.id },
          data: {
            status,
            itemsSynced: 0,
            errorMessage: warnings.join(' | ') || 'Workspace sync failed',
            finishedAt,
          },
        });
        return {
          synced: false,
          itemsSynced: 0,
          warnings,
          lastSyncedAt: finishedAt.toISOString(),
        };
      }

      await this.prisma.$transaction([
        this.prisma.workspaceSyncLog.update({
          where: { id: log.id },
          data: {
            status,
            itemsSynced: totalItems,
            errorMessage: warnings.length > 0 ? warnings.join(' | ') : null,
            finishedAt,
          },
        }),
        this.prisma.googleAccountConnection.updateMany({
          where: { userId },
          data: { lastSyncedAt: finishedAt },
        }),
      ]);

      return {
        synced: true,
        itemsSynced: totalItems,
        warnings,
        lastSyncedAt: finishedAt.toISOString(),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.prisma.workspaceSyncLog.update({
        where: { id: log.id },
        data: {
          status: WorkspaceSyncStatus.FAILED,
          errorMessage: msg,
          finishedAt: new Date(),
        },
      });
      throw err;
    }
  }

  /** Trigger a non-blocking background sync (e.g. right after OAuth connect or stale Overview read). */
  triggerBackgroundSync(userId: string): void {
    if (this.activeSyncs.has(userId)) return;
    void this.syncWorkspace(userId, WorkspaceSyncScope.ALL, false).catch((err) => {
      this.logger.warn(
        `Background workspace sync failed for user ${userId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  async getCalendarEventsForRange(
    userId: string,
    fromDate: string,
    toDate: string,
  ): Promise<{
    connected: boolean;
    lastSyncedAt: string | null;
    events: WorkspaceCalendarEventItem[];
  }> {
    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
      select: { status: true, lastSyncedAt: true },
    });

    if (!connection || connection.status !== GoogleConnectionStatus.CONNECTED) {
      return { connected: false, lastSyncedAt: null, events: [] };
    }

    const stale =
      !connection.lastSyncedAt ||
      Date.now() - connection.lastSyncedAt.getTime() > AUTO_SYNC_STALE_MS;
    if (stale) {
      this.triggerBackgroundSync(userId);
    }

    const from = parseStrictColomboDate(fromDate, false);
    const to = parseStrictColomboDate(toDate, true);
    if (to.getTime() < from.getTime()) {
      throw new BadRequestException('to date must be on or after from date.');
    }
    const spanDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
    if (spanDays > MAX_CALENDAR_RANGE_DAYS) {
      throw new BadRequestException(
        `Calendar range cannot exceed ${MAX_CALENDAR_RANGE_DAYS} days.`,
      );
    }

    const rows = await this.prisma.workspaceCalendarEvent.findMany({
      where: {
        userId,
        endAt: { gte: from },
        startAt: { lte: to },
      },
      orderBy: { startAt: 'asc' },
    });

    return {
      connected: true,
      lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
      events: rows.map((row) => ({
        id: row.id,
        sourceType: row.sourceType,
        externalId: row.externalId,
        title: row.title,
        description: row.description,
        startAt: row.startAt.toISOString(),
        endAt: row.endAt.toISOString(),
        allDay: row.allDay,
        categoryColor: row.categoryColor,
        externalUrl: row.externalUrl,
        courseName: row.courseName,
        organizerEmail: row.organizerEmail,
        participants: parseParticipants(row.participantsJson),
        status: row.status,
      })),
    };
  }

  async getSummary(userId: string): Promise<WorkspaceSummaryResponse> {
    const connection = await this.oauth.getConnectionStatus(userId);
    const { favourites, labels } = await this.org.countFavouritesAndLabels(userId);

    if (!connection.connected) {
      return {
        connection,
        counts: {
          sheets: 0,
          docs: 0,
          favourites,
          labels,
          courses: 0,
          upcomingDeadlines: 0,
          upcomingMeetings: 0,
          pastMeetings: 0,
        },
        warnings: [],
      };
    }

    const warnings: string[] = [];
    const [sheetsRes, docsRes, classroomRes, meetingsRes] = await Promise.all([
      this.drive
        .listFiles(userId, { type: WorkspaceResourceType.SHEET })
        .catch((e) => {
          warnings.push(`Google Sheets: ${e instanceof Error ? e.message : 'unavailable'}`);
          return { files: [], totalAvailable: 0, permissionNotice: null };
        }),
      this.drive
        .listFiles(userId, { type: WorkspaceResourceType.DOC })
        .catch((e) => {
          warnings.push(`Google Docs: ${e instanceof Error ? e.message : 'unavailable'}`);
          return { files: [], totalAvailable: 0, permissionNotice: null };
        }),
      this.classroom.listCoursesAndActivities(userId).catch((e) => {
        warnings.push(`Google Classroom: ${e instanceof Error ? e.message : 'unavailable'}`);
        return { courses: [], activities: [], permissionNotice: null };
      }),
      this.meet.listMeetings(userId).catch((e) => {
        warnings.push(`Google Meet: ${e instanceof Error ? e.message : 'unavailable'}`);
        return { upcoming: [], past: [], permissionNotice: null };
      }),
    ]);

    if (sheetsRes.permissionNotice) warnings.push(sheetsRes.permissionNotice);
    if (classroomRes.permissionNotice) warnings.push(classroomRes.permissionNotice);
    if (meetingsRes.permissionNotice) warnings.push(meetingsRes.permissionNotice);

    const upcomingDeadlines = classroomRes.activities.filter(
      (a) => a.status === 'UPCOMING' || a.status === 'DUE_TODAY',
    ).length;

    return {
      connection,
      counts: {
        sheets: sheetsRes.totalAvailable,
        docs: docsRes.totalAvailable,
        favourites,
        labels,
        courses: classroomRes.courses.length,
        upcomingDeadlines,
        upcomingMeetings: meetingsRes.upcoming.length,
        pastMeetings: meetingsRes.past.length,
      },
      warnings: Array.from(new Set(warnings)),
    };
  }

  async globalSearch(
    userId: string,
    rawQuery: string,
  ): Promise<WorkspaceSearchResponse> {
    const query = rawQuery.trim();
    if (!query) {
      return {
        query: '',
        sheets: [],
        docs: [],
        courses: [],
        activities: [],
        meetings: [],
      };
    }

    const needle = query.toLowerCase();
    const [sheetsRes, docsRes, classroomRes, meetingsRes] = await Promise.all([
      this.drive
        .listFiles(userId, { type: WorkspaceResourceType.SHEET, q: query })
        .catch(() => ({ files: [], totalAvailable: 0, permissionNotice: null })),
      this.drive
        .listFiles(userId, { type: WorkspaceResourceType.DOC, q: query })
        .catch(() => ({ files: [], totalAvailable: 0, permissionNotice: null })),
      this.classroom
        .listCoursesAndActivities(userId)
        .catch(() => ({ courses: [], activities: [], permissionNotice: null })),
      this.meet
        .listMeetings(userId)
        .catch(() => ({ upcoming: [], past: [], permissionNotice: null })),
    ]);

    const courses = classroomRes.courses.filter(
      (c) =>
        c.name.toLowerCase().includes(needle) ||
        (c.section?.toLowerCase().includes(needle) ?? false) ||
        (c.description?.toLowerCase().includes(needle) ?? false) ||
        (c.enrollmentCode?.toLowerCase().includes(needle) ?? false),
    );

    const activities = classroomRes.activities.filter(
      (a) =>
        a.title.toLowerCase().includes(needle) ||
        a.courseName.toLowerCase().includes(needle) ||
        (a.description?.toLowerCase().includes(needle) ?? false),
    );

    const meetings = [...meetingsRes.upcoming, ...meetingsRes.past].filter(
      (m) =>
        m.title.toLowerCase().includes(needle) ||
        (m.description?.toLowerCase().includes(needle) ?? false) ||
        (m.notes?.toLowerCase().includes(needle) ?? false) ||
        m.participants.some((p) => p.email.toLowerCase().includes(needle)),
    );

    return {
      query,
      sheets: sheetsRes.files.slice(0, 12),
      docs: docsRes.files.slice(0, 12),
      courses: courses.slice(0, 10),
      activities: activities.slice(0, 12),
      meetings: meetings.slice(0, 12),
    };
  }
}
