import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  WorkspaceCalendarSource,
  WorkspaceMeetingStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateWorkspaceMeetingDto,
  UpdateWorkspaceMeetingDto,
} from './dto/workspace.dto';
import {
  GoogleApiError,
  WorkspaceGoogleClientService,
} from './workspace-google-client.service';
import { WorkspaceOAuthService } from './workspace-oauth.service';
import type {
  MeetingParticipant,
  WorkspaceMeetingItem,
} from './workspace.types';

const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3';
const COLOMBO_TZ = 'Asia/Colombo';
const COLOMBO_OFFSET = '+05:30';
const SYNC_STALE_MS = 10 * 60 * 1000;
const MAX_CALENDAR_SYNC_PAGES = 5;
const MEETING_NOTES_MARKER = '\n\nMeeting Notes:\n';

function splitDescriptionAndNotes(raw?: string | null): {
  description: string | null;
  notes: string | null;
} {
  if (!raw) return { description: null, notes: null };
  const idx = raw.indexOf(MEETING_NOTES_MARKER);
  if (idx === -1) {
    return { description: raw.trim() || null, notes: null };
  }
  const desc = raw.slice(0, idx).trim() || null;
  const notes = raw.slice(idx + MEETING_NOTES_MARKER.length).trim() || null;
  return { description: desc, notes };
}

function combineDescriptionAndNotes(
  description?: string | null,
  notes?: string | null,
): string {
  const cleanDesc = description?.trim() ?? '';
  const cleanNotes = notes?.trim() ?? '';
  if (cleanDesc && cleanNotes) {
    return `${cleanDesc}${MEETING_NOTES_MARKER}${cleanNotes}`;
  }
  if (cleanNotes) {
    return `${MEETING_NOTES_MARKER.trimStart()}${cleanNotes}`;
  }
  return cleanDesc;
}

type RawGoogleCalendarEvent = {
  id?: string;
  etag?: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  organizer?: { email?: string; displayName?: string; self?: boolean };
  attendees?: Array<{
    email?: string;
    displayName?: string;
    responseStatus?: string;
    organizer?: boolean;
  }>;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
};

function parseColomboDateTime(date: string, time: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    throw new BadRequestException(`Invalid date: ${date}`);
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
    throw new BadRequestException(`Invalid calendar date: ${date}`);
  }
  const dt = new Date(`${date}T${time}:00${COLOMBO_OFFSET}`);
  if (Number.isNaN(dt.getTime())) {
    throw new BadRequestException(`Invalid date or time: ${date} ${time}`);
  }
  return dt;
}

function extractMeetUrl(event: RawGoogleCalendarEvent): string | null {
  if (event.hangoutLink) return event.hangoutLink;
  const videoEntry = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === 'video' && Boolean(entry.uri),
  );
  return videoEntry?.uri ?? null;
}

function parseEventBounds(event: RawGoogleCalendarEvent): {
  startAt: Date;
  endAt: Date;
  allDay: boolean;
} | null {
  const startRaw = event.start?.dateTime ?? event.start?.date;
  const endRaw = event.end?.dateTime ?? event.end?.date;
  if (!startRaw) return null;

  const allDay = Boolean(event.start?.date && !event.start?.dateTime);
  const startAt = allDay
    ? new Date(`${startRaw}T00:00:00${COLOMBO_OFFSET}`)
    : new Date(startRaw);
  const endAt = endRaw
    ? allDay
      ? new Date(`${endRaw}T00:00:00${COLOMBO_OFFSET}`)
      : new Date(endRaw)
    : new Date(startAt.getTime() + 60 * 60 * 1000);

  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return null;
  }
  return { startAt, endAt, allDay };
}

function normalizeParticipants(raw: unknown): MeetingParticipant[] {
  if (!Array.isArray(raw)) return [];
  const out: MeetingParticipant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.email !== 'string' || !rec.email.trim()) continue;
    out.push({
      email: rec.email.trim().toLowerCase(),
      displayName:
        typeof rec.displayName === 'string' ? rec.displayName : null,
      responseStatus:
        typeof rec.responseStatus === 'string' ? rec.responseStatus : null,
      organizer: Boolean(rec.organizer),
    });
  }
  return out;
}

function toMeetingItem(
  row: {
    id: string;
    googleEventId: string;
    title: string;
    description: string | null;
    notes: string | null;
    startAt: Date;
    endAt: Date;
    meetUrl: string | null;
    htmlLink: string | null;
    organizerEmail: string | null;
    organizerName: string | null;
    isOrganizer: boolean;
    attendeesJson: Prisma.JsonValue | null;
    status: WorkspaceMeetingStatus;
  },
  nowMs: number,
): WorkspaceMeetingItem {
  const isCancelled = row.status === WorkspaceMeetingStatus.CANCELLED;
  const isPast = isCancelled || row.endAt.getTime() < nowMs;
  const isInProgress =
    !isCancelled &&
    row.startAt.getTime() <= nowMs &&
    row.endAt.getTime() >= nowMs;

  const displayStatus: WorkspaceMeetingItem['displayStatus'] = isCancelled
    ? 'Cancelled'
    : isPast
      ? 'Past Meeting'
      : isInProgress
        ? 'In Progress'
        : 'Upcoming';

  return {
    id: row.id,
    googleEventId: row.googleEventId,
    title: row.title,
    description: row.description,
    notes: row.notes,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    meetUrl: row.meetUrl,
    htmlLink: row.htmlLink,
    organizerEmail: row.organizerEmail,
    organizerName: row.organizerName,
    isOrganizer: row.isOrganizer,
    participants: normalizeParticipants(row.attendeesJson),
    status: row.status,
    displayStatus,
    isPast,
  };
}

@Injectable()
export class WorkspaceMeetService {
  private readonly logger = new Logger(WorkspaceMeetService.name);
  private readonly inflightCalendarSync = new Map<
    string,
    Promise<{
      meetingsSynced: number;
      calendarEventsSynced: number;
      permissionNotice: string | null;
    }>
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly googleClient: WorkspaceGoogleClientService,
    private readonly oauth: WorkspaceOAuthService,
  ) {}

  async listMeetings(
    userId: string,
    refresh = false,
  ): Promise<{
    upcoming: WorkspaceMeetingItem[];
    past: WorkspaceMeetingItem[];
    permissionNotice: string | null;
  }> {
    let permissionNotice: string | null = null;
    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
      select: { status: true, lastSyncedAt: true },
    });

    if (connection && connection.status === 'CONNECTED') {
      const stale =
        refresh ||
        !connection.lastSyncedAt ||
        Date.now() - connection.lastSyncedAt.getTime() > SYNC_STALE_MS;
      if (stale) {
        const res = await this.syncFromGoogleCalendar(userId);
        permissionNotice = res.permissionNotice;
      }
    }

    const rows = await this.prisma.workspaceMeeting.findMany({
      where: { userId },
      orderBy: { startAt: 'desc' },
      take: 250,
    });
    rows.reverse();

    const nowMs = Date.now();
    const upcoming: WorkspaceMeetingItem[] = [];
    const past: WorkspaceMeetingItem[] = [];

    for (const row of rows) {
      const mapped = toMeetingItem(row, nowMs);
      if (mapped.isPast) {
        past.push(mapped);
      } else {
        upcoming.push(mapped);
      }
    }

    // Upcoming soonest-first; Past most-recent-first.
    past.sort((a, b) => b.startAt.localeCompare(a.startAt));

    return { upcoming, past, permissionNotice };
  }

  async createMeeting(
    userId: string,
    dto: CreateWorkspaceMeetingDto,
  ): Promise<WorkspaceMeetingItem> {
    const startAt = parseColomboDateTime(dto.date, dto.startTime);
    const endAt = parseColomboDateTime(dto.date, dto.endTime);
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException('End time must be after start time.');
    }

    const { googleEmail } = await this.oauth.getValidAccessToken(userId);
    const uniqueEmails = Array.from(
      new Set(
        (dto.participants ?? [])
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    const combinedDescription = combineDescriptionAndNotes(
      dto.description,
      dto.notes,
    );

    const payload = {
      summary: dto.title.trim(),
      description: combinedDescription || undefined,
      start: { dateTime: startAt.toISOString(), timeZone: COLOMBO_TZ },
      end: { dateTime: endAt.toISOString(), timeZone: COLOMBO_TZ },
      attendees: uniqueEmails.map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: randomUUID(),
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    };

    const created = await this.googleClient.request<RawGoogleCalendarEvent>(
      userId,
      `${CALENDAR_BASE}/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all`,
      { method: 'POST', body: payload },
    );

    if (!created.id) {
      throw new BadRequestException(
        'Google Calendar did not return a valid meeting event ID.',
      );
    }

    const meetUrl = extractMeetUrl(created);
    const participants: MeetingParticipant[] = (created.attendees ?? [])
      .filter((a) => Boolean(a.email))
      .map((a) => ({
        email: a.email!.toLowerCase(),
        displayName: a.displayName ?? null,
        responseStatus: a.responseStatus ?? 'needsAction',
        organizer: Boolean(a.organizer),
      }));

    const now = new Date();
    const saved = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workspaceMeeting.upsert({
        where: {
          userId_googleEventId: { userId, googleEventId: created.id! },
        },
        create: {
          userId,
          googleEventId: created.id!,
          googleCalendarId: 'primary',
          title: created.summary ?? dto.title.trim(),
          description: dto.description?.trim() || null,
          notes: dto.notes?.trim() || null,
          startAt,
          endAt,
          meetUrl,
          htmlLink: created.htmlLink ?? null,
          organizerEmail:
            created.organizer?.email?.toLowerCase() ?? googleEmail,
          organizerName: created.organizer?.displayName ?? null,
          isOrganizer: true,
          attendeesJson: participants as unknown as Prisma.InputJsonValue,
          status: WorkspaceMeetingStatus.SCHEDULED,
          etag: created.etag ?? null,
          lastSyncedAt: now,
        },
        update: {
          title: created.summary ?? dto.title.trim(),
          description: dto.description?.trim() || null,
          notes: dto.notes?.trim() || null,
          startAt,
          endAt,
          meetUrl,
          htmlLink: created.htmlLink ?? null,
          attendeesJson: participants as unknown as Prisma.InputJsonValue,
          status: WorkspaceMeetingStatus.SCHEDULED,
          etag: created.etag ?? null,
          lastSyncedAt: now,
        },
      });
      await this.upsertMeetCalendarEvent(userId, row, participants, tx);
      return row;
    });

    return toMeetingItem(saved, Date.now());
  }

  async updateMeeting(
    userId: string,
    meetingId: string,
    dto: UpdateWorkspaceMeetingDto,
  ): Promise<WorkspaceMeetingItem> {
    const existing = await this.prisma.workspaceMeeting.findFirst({
      where: { id: meetingId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Meeting not found.');
    }
    if (!existing.isOrganizer) {
      throw new ForbiddenException(
        'Only the meeting organizer can edit this Google Meet event.',
      );
    }
    if (existing.status === WorkspaceMeetingStatus.CANCELLED) {
      throw new BadRequestException('Cannot edit a cancelled meeting.');
    }

    const existingColombo = new Date(
      existing.startAt.getTime() + 5.5 * 60 * 60 * 1000,
    );
    const existingEndColombo = new Date(
      existing.endAt.getTime() + 5.5 * 60 * 60 * 1000,
    );
    const dateStr = dto.date ?? existingColombo.toISOString().slice(0, 10);
    const startStr =
      dto.startTime ?? existingColombo.toISOString().slice(11, 16);
    const endStr =
      dto.endTime ?? existingEndColombo.toISOString().slice(11, 16);

    const startAt = parseColomboDateTime(dateStr, startStr);
    const endAt = parseColomboDateTime(dateStr, endStr);
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException('End time must be after start time.');
    }

    const nextTitle = dto.title?.trim() ?? existing.title;
    const nextDescription =
      dto.description !== undefined
        ? dto.description.trim() || null
        : existing.description;
    const nextNotes =
      dto.notes !== undefined ? dto.notes.trim() || null : existing.notes;
    const combinedDescription = combineDescriptionAndNotes(
      nextDescription,
      nextNotes,
    );

    const patchBody: Record<string, unknown> = {
      summary: nextTitle,
      description: combinedDescription || '',
      start: { dateTime: startAt.toISOString(), timeZone: COLOMBO_TZ },
      end: { dateTime: endAt.toISOString(), timeZone: COLOMBO_TZ },
    };

    if (dto.participants !== undefined) {
      const uniqueEmails = Array.from(
        new Set(
          dto.participants.map((e) => e.trim().toLowerCase()).filter(Boolean),
        ),
      );
      patchBody.attendees = uniqueEmails.map((email) => ({ email }));
    }

    const updatedRemote =
      await this.googleClient.request<RawGoogleCalendarEvent>(
        userId,
        `${CALENDAR_BASE}/calendars/${encodeURIComponent(existing.googleCalendarId)}/events/${encodeURIComponent(existing.googleEventId)}?sendUpdates=all`,
        { method: 'PATCH', body: patchBody },
      );

    const participants: MeetingParticipant[] = updatedRemote.attendees
      ? updatedRemote.attendees
          .filter((a) => Boolean(a.email))
          .map((a) => ({
            email: a.email!.toLowerCase(),
            displayName: a.displayName ?? null,
            responseStatus: a.responseStatus ?? 'needsAction',
            organizer: Boolean(a.organizer),
          }))
      : normalizeParticipants(existing.attendeesJson);

    const saved = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workspaceMeeting.update({
        where: { id: existing.id },
        data: {
          title: updatedRemote.summary ?? nextTitle,
          description: nextDescription,
          notes: nextNotes,
          startAt,
          endAt,
          meetUrl: extractMeetUrl(updatedRemote) ?? existing.meetUrl,
          htmlLink: updatedRemote.htmlLink ?? existing.htmlLink,
          attendeesJson: participants as unknown as Prisma.InputJsonValue,
          etag: updatedRemote.etag ?? existing.etag,
          lastSyncedAt: new Date(),
        },
      });
      await this.upsertMeetCalendarEvent(userId, row, participants, tx);
      return row;
    });

    return toMeetingItem(saved, Date.now());
  }

  async cancelMeeting(
    userId: string,
    meetingId: string,
  ): Promise<{ cancelled: true; id: string }> {
    const existing = await this.prisma.workspaceMeeting.findFirst({
      where: { id: meetingId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Meeting not found.');
    }
    if (!existing.isOrganizer) {
      throw new ForbiddenException(
        'Only the meeting organizer can cancel this Google Meet event.',
      );
    }

    try {
      await this.googleClient.request<void>(
        userId,
        `${CALENDAR_BASE}/calendars/${encodeURIComponent(existing.googleCalendarId)}/events/${encodeURIComponent(existing.googleEventId)}?sendUpdates=all`,
        { method: 'DELETE', expectEmpty: true },
      );
    } catch (err) {
      if (
        !(
          err instanceof GoogleApiError &&
          (err.isNotFound || err.upstreamStatus === 410)
        )
      ) {
        throw err;
      }
    }

    await this.prisma.$transaction([
      this.prisma.workspaceMeeting.update({
        where: { id: existing.id },
        data: {
          status: WorkspaceMeetingStatus.CANCELLED,
          lastSyncedAt: new Date(),
        },
      }),
      this.prisma.workspaceCalendarEvent.deleteMany({
        where: {
          userId,
          sourceType: WorkspaceCalendarSource.GOOGLE_MEET,
          externalId: existing.googleEventId,
        },
      }),
    ]);

    return { cancelled: true, id: existing.id };
  }

  /**
   * Synchronizes Google Meet meetings and general Google Calendar events
   * into WorkspaceMeeting and WorkspaceCalendarEvent with coalesced per-user lock,
   * bounded pagination, and strict externalId deduplication.
   */
  async syncFromGoogleCalendar(userId: string): Promise<{
    meetingsSynced: number;
    calendarEventsSynced: number;
    permissionNotice: string | null;
  }> {
    const inflight = this.inflightCalendarSync.get(userId);
    if (inflight) return inflight;

    const job = this.performCalendarSync(userId).finally(() => {
      this.inflightCalendarSync.delete(userId);
    });
    this.inflightCalendarSync.set(userId, job);
    return job;
  }

  private async performCalendarSync(userId: string): Promise<{
    meetingsSynced: number;
    calendarEventsSynced: number;
    permissionNotice: string | null;
  }> {
    const { googleEmail } = await this.oauth.getValidAccessToken(userId);
    const now = Date.now();
    const timeMin = new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString();
    const timeMax = new Date(now + 180 * 24 * 60 * 60 * 1000).toISOString();

    const items: RawGoogleCalendarEvent[] = [];
    let pageToken: string | undefined;
    let truncated = false;

    try {
      for (let page = 0; page < MAX_CALENDAR_SYNC_PAGES; page++) {
        const params = new URLSearchParams({
          timeMin,
          timeMax,
          singleEvents: 'true',
          orderBy: 'startTime',
          maxResults: '250',
        });
        if (pageToken) {
          params.set('pageToken', pageToken);
        }

        const response = await this.googleClient.request<{
          items?: RawGoogleCalendarEvent[];
          nextPageToken?: string;
        }>(
          userId,
          `${CALENDAR_BASE}/calendars/primary/events?${params.toString()}`,
        );

        items.push(...(response.items ?? []));
        if (!response.nextPageToken) {
          pageToken = undefined;
          break;
        }
        pageToken = response.nextPageToken;
        if (page === MAX_CALENDAR_SYNC_PAGES - 1) {
          truncated = true;
        }
      }
    } catch (err) {
      if (err instanceof GoogleApiError && err.isPermissionError) {
        this.logger.warn(
          `Calendar permission restricted for user ${userId}: ${err.message}`,
        );
        return {
          meetingsSynced: 0,
          calendarEventsSynced: 0,
          permissionNotice:
            'Google Calendar permission was not granted. Reconnect your Google account to sync Google Meet and Calendar events.',
        };
      }
      throw err;
    }

    const activeMeetEventIds: string[] = [];
    const activeCalEventIds: string[] = [];
    const syncedAt = new Date();
    let lastFetchedStartAt: Date | null = null;

    for (const ev of items) {
      if (!ev.id || ev.status === 'cancelled') continue;
      const bounds = parseEventBounds(ev);
      if (!bounds) continue;
      lastFetchedStartAt = bounds.startAt;

      const meetUrl = extractMeetUrl(ev);
      const organizerEmail = ev.organizer?.email?.toLowerCase() ?? null;
      const isOrganizer =
        Boolean(ev.organizer?.self) ||
        (Boolean(organizerEmail) && organizerEmail === googleEmail.toLowerCase());
      const participants: MeetingParticipant[] = (ev.attendees ?? [])
        .filter((a) => Boolean(a.email))
        .map((a) => ({
          email: a.email!.toLowerCase(),
          displayName: a.displayName ?? null,
          responseStatus: a.responseStatus ?? null,
          organizer: Boolean(a.organizer),
        }));

      if (meetUrl) {
        activeMeetEventIds.push(ev.id);
        const parsed = splitDescriptionAndNotes(ev.description);
        const saved = await this.prisma.workspaceMeeting.upsert({
          where: {
            userId_googleEventId: { userId, googleEventId: ev.id },
          },
          create: {
            userId,
            googleEventId: ev.id,
            googleCalendarId: 'primary',
            title: ev.summary?.trim() || 'Google Meet',
            description: parsed.description,
            notes: parsed.notes,
            startAt: bounds.startAt,
            endAt: bounds.endAt,
            meetUrl,
            htmlLink: ev.htmlLink ?? null,
            organizerEmail,
            organizerName: ev.organizer?.displayName ?? null,
            isOrganizer,
            attendeesJson: participants as unknown as Prisma.InputJsonValue,
            status: WorkspaceMeetingStatus.SCHEDULED,
            etag: ev.etag ?? null,
            lastSyncedAt: syncedAt,
          },
          update: {
            title: ev.summary?.trim() || 'Google Meet',
            description: parsed.description,
            ...(parsed.notes !== null ? { notes: parsed.notes } : {}),
            startAt: bounds.startAt,
            endAt: bounds.endAt,
            meetUrl,
            htmlLink: ev.htmlLink ?? null,
            organizerEmail,
            organizerName: ev.organizer?.displayName ?? null,
            isOrganizer,
            attendeesJson: participants as unknown as Prisma.InputJsonValue,
            status: WorkspaceMeetingStatus.SCHEDULED,
            etag: ev.etag ?? null,
            lastSyncedAt: syncedAt,
          },
        });
        await this.upsertMeetCalendarEvent(userId, saved, participants);
      } else {
        activeCalEventIds.push(ev.id);
        await this.prisma.workspaceCalendarEvent.upsert({
          where: {
            userId_sourceType_externalId: {
              userId,
              sourceType: WorkspaceCalendarSource.GOOGLE_CALENDAR,
              externalId: ev.id,
            },
          },
          create: {
            userId,
            sourceType: WorkspaceCalendarSource.GOOGLE_CALENDAR,
            externalId: ev.id,
            title: ev.summary?.trim() || 'Calendar Event',
            description: ev.description ?? null,
            startAt: bounds.startAt,
            endAt: bounds.endAt,
            allDay: bounds.allDay,
            categoryColor: '#0891b2',
            externalUrl: ev.htmlLink ?? null,
            organizerEmail,
            participantsJson: participants as unknown as Prisma.InputJsonValue,
            status: (ev.status ?? 'CONFIRMED').toUpperCase(),
            etag: ev.etag ?? null,
            lastSyncedAt: syncedAt,
          },
          update: {
            title: ev.summary?.trim() || 'Calendar Event',
            description: ev.description ?? null,
            startAt: bounds.startAt,
            endAt: bounds.endAt,
            allDay: bounds.allDay,
            externalUrl: ev.htmlLink ?? null,
            organizerEmail,
            participantsJson: participants as unknown as Prisma.InputJsonValue,
            status: (ev.status ?? 'CONFIRMED').toUpperCase(),
            etag: ev.etag ?? null,
            lastSyncedAt: syncedAt,
          },
        });
      }
    }

    // Reconcile deleted/cancelled upstream events safely within the actually fetched range.
    const windowStart = new Date(timeMin);
    const windowEnd =
      truncated && lastFetchedStartAt ? lastFetchedStartAt : new Date(timeMax);
    await this.prisma.$transaction([
      this.prisma.workspaceMeeting.updateMany({
        where: {
          userId,
          status: WorkspaceMeetingStatus.SCHEDULED,
          startAt: { gte: windowStart, lte: windowEnd },
          ...(activeMeetEventIds.length > 0
            ? { googleEventId: { notIn: activeMeetEventIds } }
            : {}),
        },
        data: {
          status: WorkspaceMeetingStatus.CANCELLED,
          lastSyncedAt: syncedAt,
        },
      }),
      this.prisma.workspaceCalendarEvent.deleteMany({
        where: {
          userId,
          sourceType: WorkspaceCalendarSource.GOOGLE_MEET,
          startAt: { gte: windowStart, lte: windowEnd },
          ...(activeMeetEventIds.length > 0
            ? { externalId: { notIn: activeMeetEventIds } }
            : {}),
        },
      }),
      this.prisma.workspaceCalendarEvent.deleteMany({
        where: {
          userId,
          sourceType: WorkspaceCalendarSource.GOOGLE_CALENDAR,
          startAt: { gte: windowStart, lte: windowEnd },
          ...(activeCalEventIds.length > 0
            ? { externalId: { notIn: activeCalEventIds } }
            : {}),
        },
      }),
      this.prisma.googleAccountConnection.updateMany({
        where: { userId },
        data: { lastSyncedAt: syncedAt },
      }),
    ]);

    return {
      meetingsSynced: activeMeetEventIds.length,
      calendarEventsSynced: activeCalEventIds.length,
      permissionNotice: null,
    };
  }

  private async upsertMeetCalendarEvent(
    userId: string,
    meeting: {
      googleEventId: string;
      title: string;
      description: string | null;
      startAt: Date;
      endAt: Date;
      meetUrl: string | null;
      htmlLink: string | null;
      organizerEmail: string | null;
      etag: string | null;
    },
    participants: MeetingParticipant[],
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.workspaceCalendarEvent.upsert({
      where: {
        userId_sourceType_externalId: {
          userId,
          sourceType: WorkspaceCalendarSource.GOOGLE_MEET,
          externalId: meeting.googleEventId,
        },
      },
      create: {
        userId,
        sourceType: WorkspaceCalendarSource.GOOGLE_MEET,
        externalId: meeting.googleEventId,
        title: meeting.title,
        description: meeting.description,
        startAt: meeting.startAt,
        endAt: meeting.endAt,
        allDay: false,
        categoryColor: '#059669',
        externalUrl: meeting.meetUrl ?? meeting.htmlLink,
        organizerEmail: meeting.organizerEmail,
        participantsJson: participants as unknown as Prisma.InputJsonValue,
        status: 'CONFIRMED',
        etag: meeting.etag,
        lastSyncedAt: new Date(),
      },
      update: {
        title: meeting.title,
        description: meeting.description,
        startAt: meeting.startAt,
        endAt: meeting.endAt,
        externalUrl: meeting.meetUrl ?? meeting.htmlLink,
        organizerEmail: meeting.organizerEmail,
        participantsJson: participants as unknown as Prisma.InputJsonValue,
        status: 'CONFIRMED',
        etag: meeting.etag,
        lastSyncedAt: new Date(),
      },
    });
  }
}
