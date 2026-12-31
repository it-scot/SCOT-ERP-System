jest.mock('@nestjs/mapped-types', () => ({
  PartialType: (cls: unknown) => cls,
}));

import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  BookingReasonType,
  BookingStatus,
  EmploymentStatus,
  OnboardingStatus,
  Role,
} from '@prisma/client';
import { readFileSync } from 'fs';
import { join } from 'path';
import { BookingsService } from './bookings/bookings.service';
import {
  InternalAccessGuard,
  InternalWriteGuard,
  type RequestWithActor,
} from './common/guards/internal-access.guard';
import { NotificationsController } from './notifications/notifications.controller';
import { OnboardingService } from './onboarding/onboarding.service';
import { PoliciesService } from './policies/policies.service';
import { SalarySlipController } from './salary-slips/salary-slip.controller';
import { SalarySlipService } from './salary-slips/salary-slip.service';
import { TicketsService } from './tickets/tickets.service';
import { UserController } from './users/user.controller';
import { UserService } from './users/user.service';

function makeHttpContext(req: Partial<RequestWithActor>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => () => undefined,
    getClass: () => class Dummy {},
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('Security & Performance Hardening', () => {
  const hrUser = {
    id: 'hr-1',
    role: Role.HR,
    status: EmploymentStatus.PERMANENT,
  };
  const empUser = {
    id: 'emp-1',
    role: Role.EMPLOYEE,
    status: EmploymentStatus.PERMANENT,
  };
  const emp2User = {
    id: 'emp-2',
    role: Role.EMPLOYEE,
    status: EmploymentStatus.PERMANENT,
  };
  const diUser = {
    id: 'di-1',
    role: Role.DI,
    status: EmploymentStatus.PERMANENT,
  };

  const userLookup = new Map([
    [hrUser.id, hrUser],
    [empUser.id, empUser],
    [emp2User.id, emp2User],
    [diUser.id, diUser],
  ]);

  const mockPrisma = {
    user: {
      findUnique: jest.fn(({ where: { id } }: { where: { id: string } }) =>
        Promise.resolve(userLookup.get(id) ?? null),
      ),
      count: jest.fn(() => Promise.resolve(25)),
      findMany: jest.fn(() => Promise.resolve([empUser, emp2User])),
    },
    salarySlip: {
      findMany: jest.fn(() =>
        Promise.resolve([
          {
            id: 'slip-1',
            year: 2026,
            month: 1,
            fileUrl: 'data:application/pdf;base64,AAA',
          },
        ]),
      ),
    },
    policyDocument: {
      count: jest.fn(() => Promise.resolve(30)),
      findMany: jest.fn(() => Promise.resolve([{ id: 'pol-1' }])),
    },
    onboardingCandidate: {
      findUnique: jest.fn(),
    },
    booking: {
      findMany: jest.fn(),
    },
    classroom: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };

  const reflector = {
    getAllAndOverride: jest.fn(() => false),
  } as unknown as Reflector;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.INTERNAL_API_SECRET;
  });

  describe('1. InternalAccessGuard & InternalWriteGuard', () => {
    it('rejects requests without x-actor-user-id header', async () => {
      const guard = new InternalAccessGuard(mockPrisma as never, reflector);
      const ctx = makeHttpContext({
        method: 'GET',
        headers: {},
        query: {},
        body: {},
      });
      await expect(guard.canActivate(ctx)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects privileged actorRole spoofing from an employee', async () => {
      const guard = new InternalWriteGuard(mockPrisma as never, reflector);
      const ctx = makeHttpContext({
        method: 'POST',
        headers: { 'x-actor-user-id': empUser.id },
        body: { actorRole: Role.HR },
        query: {},
      });
      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it('rejects privileged actorRole spoofing in query even when body contains empty/benign actorRole', async () => {
      const guard = new InternalWriteGuard(mockPrisma as never, reflector);
      const ctx = makeHttpContext({
        method: 'DELETE',
        headers: { 'x-actor-user-id': empUser.id },
        body: { actorRole: '', actorUserId: empUser.id },
        query: { actorRole: Role.HR, actorUserId: hrUser.id },
      });
      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it('allows GET requests through InternalWriteGuard (dashboard switcher stays working)', async () => {
      const guard = new InternalWriteGuard(mockPrisma as never, reflector);
      const ctx = makeHttpContext({
        method: 'GET',
        headers: {},
        query: {},
        body: {},
      });
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('allows valid HR write requests and attaches verified actor', async () => {
      const guard = new InternalWriteGuard(mockPrisma as never, reflector);
      const req: Partial<RequestWithActor> = {
        method: 'POST',
        headers: { 'x-actor-user-id': hrUser.id },
        body: { actorRole: Role.HR },
        query: {},
      };
      await expect(guard.canActivate(makeHttpContext(req))).resolves.toBe(true);
      expect(req.actor).toEqual(hrUser);
    });
  });

  describe('2. Salary slips access', () => {
    const service = new SalarySlipService(mockPrisma as never, {} as never);
    const controller = new SalarySlipController(service);

    it('allows HR to view any staff member salary slips', async () => {
      const req = { actor: hrUser } as RequestWithActor;
      const slips = await controller.findAll(
        { userId: empUser.id, actorId: empUser.id, actorRole: Role.EMPLOYEE },
        req,
      );
      expect(slips).toHaveLength(1);
    });

    it('allows an employee to view their own salary slips', async () => {
      const req = { actor: empUser } as RequestWithActor;
      const slips = await controller.findAll(
        { userId: empUser.id, actorId: empUser.id, actorRole: Role.EMPLOYEE },
        req,
      );
      expect(slips).toHaveLength(1);
    });

    it('blocks an employee from viewing another staff member salary slips even with forged query params', async () => {
      const req = { actor: empUser } as RequestWithActor;
      await expect(
        controller.findAll(
          { userId: emp2User.id, actorId: hrUser.id, actorRole: Role.HR },
          req,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('3. Staff export access', () => {
    const userServiceMock = {
      findAllForExport: jest.fn(() => Promise.resolve([empUser])),
    } as unknown as UserService;
    const controller = new UserController(userServiceMock);

    it('allows HR to export staff', async () => {
      const result = await controller.exportUsers({}, {
        actor: hrUser,
      } as RequestWithActor);
      expect(result).toHaveLength(1);
    });

    it('blocks non-HR (including DI and EMPLOYEE) from exporting staff', () => {
      expect(() =>
        controller.exportUsers({}, { actor: diUser } as RequestWithActor),
      ).toThrow(ForbiddenException);
      expect(() =>
        controller.exportUsers({}, { actor: empUser } as RequestWithActor),
      ).toThrow(ForbiddenException);
    });
  });

  describe('4. Notifications self-only access', () => {
    const notifServiceMock = {
      findForUser: jest.fn(() =>
        Promise.resolve({ items: [], unreadCount: 0, readCount: 0 }),
      ),
      markAllRead: jest.fn(() =>
        Promise.resolve({ items: [], unreadCount: 0, readCount: 0 }),
      ),
      clearRead: jest.fn(() =>
        Promise.resolve({ items: [], unreadCount: 0, readCount: 0 }),
      ),
      markRead: jest.fn(() => Promise.resolve({ id: 'n1', isRead: true })),
      markReadByEntity: jest.fn(() =>
        Promise.resolve({ items: [], unreadCount: 0, readCount: 1 }),
      ),
    };
    const controller = new NotificationsController(notifServiceMock as never);

    it('loads notifications for Employee, HR, and DI actors without 403', async () => {
      for (const actor of [empUser, hrUser, diUser]) {
        const req = { actor } as RequestWithActor;
        await expect(
          controller.findAll({ userId: actor.id }, req),
        ).resolves.toBeDefined();
        expect(notifServiceMock.findForUser).toHaveBeenLastCalledWith(actor.id);
      }
    });

    it('ignores tampered userId query/body params and always scopes to req.actor.id', async () => {
      const req = { actor: empUser } as RequestWithActor;
      await controller.findAll({ userId: emp2User.id }, req);
      expect(notifServiceMock.findForUser).toHaveBeenLastCalledWith(empUser.id);

      await controller.markAllRead({ userId: emp2User.id }, req);
      expect(notifServiceMock.markAllRead).toHaveBeenLastCalledWith(empUser.id);

      await controller.markRead('n1', { userId: emp2User.id }, req);
      expect(notifServiceMock.markRead).toHaveBeenLastCalledWith(
        'n1',
        empUser.id,
      );
    });

    it('marks unread notifications read by entity (task, leave, ticket) scoped to verified actor', async () => {
      const req = { actor: empUser } as RequestWithActor;
      await controller.markReadByEntity({ taskId: 'task-1' }, req);
      expect(notifServiceMock.markReadByEntity).toHaveBeenLastCalledWith(
        empUser.id,
        {
          taskId: 'task-1',
        },
      );

      await controller.markReadByEntity({ leaveRequestId: 'leave-1' }, req);
      expect(notifServiceMock.markReadByEntity).toHaveBeenLastCalledWith(
        empUser.id,
        {
          leaveRequestId: 'leave-1',
        },
      );

      await controller.markReadByEntity({ ticketId: 'ticket-1' }, req);
      expect(notifServiceMock.markReadByEntity).toHaveBeenLastCalledWith(
        empUser.id,
        {
          ticketId: 'ticket-1',
        },
      );
    });
  });

  describe('5. Pagination on users, tickets, and policies', () => {
    it('paginates GET /api/users when page/limit are provided and returns array otherwise', async () => {
      const userService = new UserService(
        mockPrisma as never,
        {} as never,
        {} as never,
        {} as never,
      );
      const paged = await userService.findAll({ page: 2, limit: 10 });
      expect(paged).toMatchObject({
        total: 25,
        page: 2,
        limit: 10,
        pageCount: 3,
      });
      expect(Array.isArray((paged as { items: unknown[] }).items)).toBe(true);

      const unpaged = await userService.findAll({});
      expect(Array.isArray(unpaged)).toBe(true);
    });

    it('paginates GET /api/policies when page/limit are provided', async () => {
      const policiesService = new PoliciesService(
        mockPrisma as never,
        {} as never,
        {} as never,
      );
      const paged = await policiesService.findAll({
        actorUserId: hrUser.id,
        actorRole: Role.HR,
        page: 1,
        limit: 10,
      });
      expect(paged).toMatchObject({
        total: 30,
        page: 1,
        limit: 10,
        pageCount: 3,
      });
    });

    it('paginates GET /api/tickets when page/limit are provided', async () => {
      const ticketsPrisma = {
        user: {
          findUnique: jest.fn(() => Promise.resolve(diUser)),
        },
        ticket: {
          count: jest.fn(() => Promise.resolve(3)),
          findMany: jest.fn((args?: { skip?: number; take?: number }) => {
            const all = [
              {
                id: 't1',
                queueNumber: 1,
                priority: 'HIGH',
                createdAt: new Date(),
                assignees: [],
                feedbacks: [],
                messages: [],
              },
              {
                id: 't2',
                queueNumber: 2,
                priority: 'LOW',
                createdAt: new Date(),
                assignees: [],
                feedbacks: [],
                messages: [],
              },
              {
                id: 't3',
                queueNumber: 3,
                priority: 'LOW',
                createdAt: new Date(),
                assignees: [],
                feedbacks: [],
                messages: [],
              },
            ];
            const start = args?.skip ?? 0;
            const end = args?.take ? start + args.take : undefined;
            return Promise.resolve(all.slice(start, end));
          }),
        },
        ticketMessage: {
          groupBy: jest.fn(() => Promise.resolve([])),
          findMany: jest.fn(() => Promise.resolve([])),
        },
        ticketReadState: {
          findMany: jest.fn(() => Promise.resolve([])),
        },
      };
      const queueMock = { ensureFresh: jest.fn(() => Promise.resolve()) };
      const ticketsService = new TicketsService(
        ticketsPrisma as never,
        {} as never,
        {} as never,
        queueMock as never,
        {} as never,
      );
      const paged = await ticketsService.findAll({
        actorUserId: diUser.id,
        actorRole: Role.DI,
        page: 1,
        limit: 2,
      });
      expect(paged).toMatchObject({
        total: 3,
        page: 1,
        limit: 2,
        pageCount: 2,
      });
      expect((paged as { items: unknown[] }).items).toHaveLength(2);
    });
  });

  describe('6. Onboarding invite token expiry (7 days)', () => {
    const onboardingService = new OnboardingService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const validToken = 'a'.repeat(32);

    it('rejects invite tokens older than 7 days', async () => {
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      mockPrisma.onboardingCandidate.findUnique.mockResolvedValueOnce({
        id: 'cand-1',
        token: validToken,
        status: OnboardingStatus.INVITED,
        createdAt: eightDaysAgo,
        confirmedAt: null,
      });
      await expect(onboardingService.publicInvite(validToken)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('redacts candidate PII once an onboarding submission is no longer INVITED', async () => {
      mockPrisma.onboardingCandidate.findUnique.mockResolvedValueOnce({
        id: 'cand-2',
        token: validToken,
        status: OnboardingStatus.SUBMITTED,
        expectedName: 'Jane Doe',
        expectedEmail: 'jane@example.com',
        joiningDate: new Date('2027-01-15T00:00:00.000Z'),
        firstName: 'Jane',
        lastName: 'Doe',
        fullName: 'Jane Secret Doe',
        dateOfBirth: new Date('1998-05-10T00:00:00.000Z'),
        profileData: { nic: '981234567V', bankAccountNumber: '1234567890' },
        submittedAt: new Date('2026-12-30T10:00:00.000Z'),
        createdAt: new Date('2026-12-28T10:00:00.000Z'),
        confirmedAt: null,
      });
      const res = await onboardingService.publicInvite(validToken);
      expect(res.open).toBe(false);
      expect(res.status).toBe(OnboardingStatus.SUBMITTED);
      expect(res.expectedEmail).toBeNull();
      expect(res.fullName).toBeNull();
      expect(res.dateOfBirth).toBeNull();
      expect(res.profileData).toEqual({});
      expect(res.documents).toEqual([]);
    });
  });

  describe('7. Public bookings omit free-text reason', () => {
    it('returns only standardized reasonType label and never free-text reason', async () => {
      mockPrisma.booking.findMany.mockResolvedValueOnce([
        {
          startDateTime: new Date('2026-12-20T09:00:00Z'),
          endDateTime: new Date('2026-12-20T10:00:00Z'),
          status: BookingStatus.CONFIRMED,
          reasonType: BookingReasonType.OTHER,
          seatCount: 20,
          classroom: { name: 'Lab 1', location: 'Building A' },
          department: { name: 'IT' },
          bookedFor: [],
          linkedFacilities: [],
        },
      ]);
      mockPrisma.classroom.findMany.mockResolvedValueOnce([
        { location: 'Building A' },
      ]);

      const bookingsService = new BookingsService(
        mockPrisma as never,
        {} as never,
        {},
      );
      const res = await bookingsService.listPublic({ date: '2026-12-20' });
      expect(res.items[0].reason).toBe('Other');
    });
  });

  describe('8. Frontend polling & CSP checks', () => {
    const repoRoot = join(__dirname, '..', '..');

    it('removes 10s polling from notifications and slows other hooks to >=15s', () => {
      const notifHook = readFileSync(
        join(repoRoot, 'frontend', 'hooks', 'use-notifications.ts'),
        'utf8',
      );
      expect(notifHook).not.toContain('refetchInterval');

      const ticketHook = readFileSync(
        join(repoRoot, 'frontend', 'hooks', 'use-tickets.ts'),
        'utf8',
      );
      expect(ticketHook).toContain('refetchInterval: 60_000');
      expect(ticketHook).toContain('refetchInterval: 120_000');
      expect(ticketHook).not.toContain('refetchInterval: 3_000');
      expect(ticketHook).not.toContain('refetchInterval: 8_000');
    });

    it('excludes localhost:3001 from production CSP connect-src', () => {
      const nextConfig = readFileSync(
        join(repoRoot, 'frontend', 'next.config.ts'),
        'utf8',
      );
      expect(nextConfig).toContain(
        '...(isDev ? ["http://localhost:3001", "ws://localhost:3001"] : [])',
      );
    });
  });
});
