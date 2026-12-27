import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  WorkspaceCalendarSource,
  WorkspaceMeetingStatus,
  WorkspaceResourceType,
} from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { WorkspaceClassroomService } from './workspace-classroom.service';
import { WorkspaceCryptoService } from './workspace-crypto.service';
import {
  GoogleApiError,
  type WorkspaceGoogleClientService,
} from './workspace-google-client.service';
import { WorkspaceMeetService } from './workspace-meet.service';
import { WorkspaceOAuthService } from './workspace-oauth.service';
import { WorkspaceOrgService } from './workspace-org.service';

describe('My Workspace — Security, Isolation & Sync Unit Tests', () => {
  beforeAll(() => {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ||
      'postgresql://localhost:5432/scot_test';
    process.env.WORKSPACE_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString(
      'hex',
    );
  });

  describe('WorkspaceCryptoService', () => {
    const crypto = new WorkspaceCryptoService();

    it('encrypts and decrypts tokens with unique random IVs and detects tampering', () => {
      const samplePayload = 'sample-oauth-access-fixture-value';
      const c1 = crypto.encrypt(samplePayload);
      const c2 = crypto.encrypt(samplePayload);

      expect(c1).not.toBe(samplePayload);
      expect(c1).not.toBe(c2);
      expect(crypto.decrypt(c1)).toBe(samplePayload);
      expect(crypto.decrypt(c2)).toBe(samplePayload);

      // Tamper with ciphertext
      const tampered = `${c1.slice(0, -4)}AAAA`;
      expect(() => crypto.decrypt(tampered)).toThrow();
    });

    it('signs and verifies OAuth state tokens and rejects tampered or expired states', () => {
      const token = crypto.signOAuthState({
        userId: 'user-1',
        nonce: 'nonce-abc',
        returnPath: '/workspace',
        exp: Date.now() + 60_000,
      });

      const verified = crypto.verifyOAuthState(token);
      expect(verified).toMatchObject({
        userId: 'user-1',
        nonce: 'nonce-abc',
        returnPath: '/workspace',
      });

      // Tampered signature
      expect(crypto.verifyOAuthState(`${token}x`)).toBeNull();

      // Expired state
      const expired = crypto.signOAuthState({
        userId: 'user-1',
        nonce: 'nonce-old',
        returnPath: '/workspace',
        exp: Date.now() - 1_000,
      });
      expect(crypto.verifyOAuthState(expired)).toBeNull();
    });
  });

  describe('WorkspaceOAuthService', () => {
    it('rejects replayed OAuth state tokens, enforces browser cookie binding, and never returns tokens in getConnectionStatus', async () => {
      const crypto = new WorkspaceCryptoService();
      const state = crypto.signOAuthState({
        userId: 'user-1',
        nonce: 'n1',
        returnPath: '/workspace',
        exp: Date.now() + 60_000,
      });
      const browserCookie = 'browser-binding-fixture-value';
      const browserTokenHash = crypto.hashToken(browserCookie);

      const prismaMock = {
        workspaceOAuthState: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'st-1',
            userId: 'user-1',
            stateHash: crypto.hashStateToken(state),
            browserTokenHash,
            codeVerifier: null,
            returnPath: '/workspace',
            expiresAt: new Date(Date.now() + 60_000),
            consumedAt: null,
          }),
          // Simulate race / replay where updateMany claims 0 rows
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        googleAccountConnection: {
          findUnique: jest.fn().mockResolvedValue({
            status: 'CONNECTED',
            googleEmail: 'staff@scot.lk',
            googleName: 'Staff Member',
            avatarUrl: null,
            grantedScopes: ['openid', 'email'],
            lastSyncedAt: new Date(),
            lastError: null,
          }),
        },
      } as unknown as PrismaService;

      const oauth = new WorkspaceOAuthService(prismaMock, crypto);

      // Missing / wrong browser cookie must fail CSRF check
      const csrfFail = await oauth.handleCallback({
        code: 'abc',
        state,
        browserCookieToken: 'wrong-cookie',
      });
      expect(csrfFail.connected).toBe(false);
      expect(csrfFail.redirectUrl).toContain('error=browser_mismatch');

      // Matching cookie still blocks replayed state
      const replay = await oauth.handleCallback({
        code: 'abc',
        state,
        browserCookieToken: browserCookie,
      });
      expect(replay.connected).toBe(false);
      expect(replay.redirectUrl).toContain('error=replayed_state');

      const status = await oauth.getConnectionStatus('user-1');
      expect(status.connected).toBe(true);
      expect(status.googleEmail).toBe('staff@scot.lk');
      expect(
        (status as unknown as Record<string, unknown>).encryptedAccessToken,
      ).toBeUndefined();
      expect(
        (status as unknown as Record<string, unknown>).accessToken,
      ).toBeUndefined();

      // GoogleApiError maps cleanly to Nest HTTP status codes instead of 500
      const apiErr = new GoogleApiError('Quota exceeded', 429, 'rateLimitExceeded');
      expect(apiErr.getStatus()).toBe(429);
    });
  });

  describe('WorkspaceOrgService — Per-Employee Isolation', () => {
    it('blocks attaching labels belonging to another employee', async () => {
      const prismaMock = {
        workspaceLabel: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      } as unknown as PrismaService;

      const org = new WorkspaceOrgService(prismaMock);

      await expect(
        org.setResourceLabels('user-1', 'file-123', {
          resourceType: WorkspaceResourceType.SHEET,
          labelIds: ['other-users-label-id'],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects duplicate label names for the same employee', async () => {
      const prismaMock = {
        workspaceLabel: {
          findFirst: jest.fn().mockResolvedValue({ id: 'lbl-1' }),
        },
      } as unknown as PrismaService;

      const org = new WorkspaceOrgService(prismaMock);

      await expect(
        org.createLabel('user-1', { name: 'Academic', color: '#2563eb' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('WorkspaceClassroomService — Graceful 403 & Idempotent Calendar Sync', () => {
    it('degrades gracefully when Classroom returns 403 permission error', async () => {
      const googleMock = {
        request: jest
          .fn()
          .mockRejectedValue(
            new GoogleApiError('Classroom is disabled for this user', 403, 'forbidden'),
          ),
      } as unknown as WorkspaceGoogleClientService;

      const prismaMock = {} as unknown as PrismaService;
      const service = new WorkspaceClassroomService(prismaMock, googleMock);

      const result = await service.listCoursesAndActivities('user-non-academic');
      expect(result.courses).toEqual([]);
      expect(result.activities).toEqual([]);
      expect(result.permissionNotice).toContain('Google Classroom');
    });

    it('upserts Classroom deadlines using deterministic externalId to avoid duplicates', async () => {
      const googleMock = {
        request: jest.fn().mockImplementation((_uid: string, url: string) => {
          if (url.includes('/courses?courseStates=ACTIVE')) {
            return Promise.resolve({
              courses: [{ id: 'c1', name: 'CS101', courseState: 'ACTIVE' }],
            });
          }
          if (url.includes('/courses?teacherId=me')) {
            return Promise.resolve({ courses: [{ id: 'c1' }] });
          }
          if (url.includes('/courses?studentId=me')) {
            return Promise.resolve({ courses: [] });
          }
          if (url.includes('/courseWork')) {
            return Promise.resolve({
              courseWork: [
                {
                  id: 'w1',
                  title: 'Lab 1',
                  state: 'PUBLISHED',
                  dueDate: { year: 2027, month: 1, day: 15 },
                  dueTime: { hours: 10, minutes: 0 },
                },
              ],
            });
          }
          if (url.includes('/teachers')) {
            return Promise.resolve({ teachers: [] });
          }
          return Promise.resolve({});
        }),
      } as unknown as WorkspaceGoogleClientService;

      const upsert = jest.fn().mockResolvedValue({});
      const deleteMany = jest.fn().mockResolvedValue({ count: 0 });
      const prismaMock = {
        workspaceCalendarEvent: { upsert, deleteMany },
      } as unknown as PrismaService;

      const service = new WorkspaceClassroomService(prismaMock, googleMock);
      const res = await service.syncToCalendar('user-1');

      expect(res.synced).toBe(1);
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_sourceType_externalId: {
              userId: 'user-1',
              sourceType: WorkspaceCalendarSource.GOOGLE_CLASSROOM,
              externalId: 'c1:w1',
            },
          },
        }),
      );
    });
  });

  describe('WorkspaceMeetService — Organizer Permissions & Past Meeting Status', () => {
    it('classifies ended meetings as Past Meeting without assuming attendance', async () => {
      const now = Date.now();
      const prismaMock = {
        googleAccountConnection: {
          findUnique: jest.fn().mockResolvedValue({
            status: 'CONNECTED',
            lastSyncedAt: new Date(now),
          }),
        },
        workspaceMeeting: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'm-past',
              googleEventId: 'ev-past',
              title: 'Yesterday Standup',
              description: null,
              notes: null,
              startAt: new Date(now - 3 * 60 * 60 * 1000),
              endAt: new Date(now - 2 * 60 * 60 * 1000),
              meetUrl: 'https://meet.google.com/abc-defg-hij',
              htmlLink: null,
              organizerEmail: 'lead@scot.lk',
              organizerName: 'Team Lead',
              isOrganizer: false,
              attendeesJson: [],
              status: WorkspaceMeetingStatus.SCHEDULED,
            },
            {
              id: 'm-up',
              googleEventId: 'ev-up',
              title: 'Tomorrow Review',
              description: null,
              notes: null,
              startAt: new Date(now + 2 * 60 * 60 * 1000),
              endAt: new Date(now + 3 * 60 * 60 * 1000),
              meetUrl: 'https://meet.google.com/xyz-uvwx-rst',
              htmlLink: null,
              organizerEmail: 'me@scot.lk',
              organizerName: 'Me',
              isOrganizer: true,
              attendeesJson: [],
              status: WorkspaceMeetingStatus.SCHEDULED,
            },
          ]),
        },
      } as unknown as PrismaService;

      const service = new WorkspaceMeetService(
        prismaMock,
        {} as WorkspaceGoogleClientService,
        {} as WorkspaceOAuthService,
      );

      const list = await service.listMeetings('user-1', false);
      expect(list.upcoming).toHaveLength(1);
      expect(list.upcoming[0].displayStatus).toBe('Upcoming');
      expect(list.past).toHaveLength(1);
      expect(list.past[0].displayStatus).toBe('Past Meeting');
      expect(list.past[0].isPast).toBe(true);
    });

    it('prevents non-organizers from editing or cancelling a Google Meet', async () => {
      const prismaMock = {
        workspaceMeeting: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'm-1',
            userId: 'user-1',
            googleEventId: 'ev-1',
            isOrganizer: false,
            status: WorkspaceMeetingStatus.SCHEDULED,
          }),
        },
      } as unknown as PrismaService;

      const service = new WorkspaceMeetService(
        prismaMock,
        {} as WorkspaceGoogleClientService,
        {} as WorkspaceOAuthService,
      );

      await expect(
        service.updateMeeting('user-1', 'm-1', { title: 'Hijack' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(service.cancelMeeting('user-1', 'm-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
