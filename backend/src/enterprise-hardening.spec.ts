import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  ServiceUnavailableException,
  type ArgumentsHost,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetStatus,
  EmploymentStatus,
  NotificationType,
  OffDayWorkStatus,
  Prisma,
  RepairStatus,
  Role,
} from '@prisma/client';
import { AssetsService } from './assets/assets.service';
import { AttendanceNotesService } from './attendance/attendance-notes.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { assertSignature } from './files/file-signature';
import { LetterService } from './letters/letter.service';
import { NotificationsService } from './notifications/notifications.service';
import {
  isPublicOrHeavyReadRequest,
  WriteThrottlerGuard,
} from './throttler/write-throttler.guard';

describe('Enterprise Hardening Invariants (Waves 1–4)', () => {
  describe('AllExceptionsFilter', () => {
    const makeHost = () => {
      const json = jest.fn();
      const status = jest.fn(() => ({ json }));
      const host = {
        getType: () => 'http',
        switchToHttp: () => ({
          getResponse: () => ({ status }),
          getRequest: () => ({ method: 'POST', originalUrl: '/api/test' }),
        }),
      } as unknown as ArgumentsHost;
      return { host, status, json };
    };

    it('preserves structured row errors for StaffImportDialog while stripping internals', () => {
      const filter = new AllExceptionsFilter();
      const { host, status, json } = makeHost();
      const errors = [{ row: 2, field: 'email', message: 'Invalid email' }];
      filter.catch(
        new BadRequestException({
          message: 'Import validation failed',
          errors,
          internalSecret: 'should-not-leak',
        }),
        host,
      );
      expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(json).toHaveBeenCalledWith({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Import validation failed',
        error: 'BAD_REQUEST',
        errors,
      });
    });

    it('preserves health diagnostic fields on ServiceUnavailableException', () => {
      const filter = new AllExceptionsFilter();
      const { host, status, json } = makeHost();
      filter.catch(
        new ServiceUnavailableException({
          status: 'error',
          database: 'down',
          checkedAt: '2026-12-26T00:00:00.000Z',
          latencyMs: 42,
        }),
        host,
      );
      expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          status: 'error',
          database: 'down',
          latencyMs: 42,
        }),
      );
    });

    it('maps Prisma P2024/P2028 to 503 and P2034 to 409', () => {
      const filter = new AllExceptionsFilter();
      const h1 = makeHost();
      filter.catch(
        new Prisma.PrismaClientKnownRequestError('pool timeout', {
          code: 'P2024',
          clientVersion: '6.16.3',
        }),
        h1.host,
      );
      expect(h1.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);

      const h2 = makeHost();
      filter.catch(
        new Prisma.PrismaClientKnownRequestError('deadlock', {
          code: 'P2034',
          clientVersion: '6.16.3',
        }),
        h2.host,
      );
      expect(h2.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    });

    it('maps raw PostgreSQL 57014 timeout to 504 and 23505 to 409', () => {
      const filter = new AllExceptionsFilter();
      const h1 = makeHost();
      const pgTimeout = Object.assign(new Error('statement timeout'), {
        code: '57014',
      });
      filter.catch(pgTimeout, h1.host);
      expect(h1.status).toHaveBeenCalledWith(HttpStatus.GATEWAY_TIMEOUT);

      const h2 = makeHost();
      const pgDup = Object.assign(new Error('duplicate key'), {
        code: '23505',
      });
      filter.catch(pgDup, h2.host);
      expect(h2.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    });
  });

  describe('WriteThrottlerGuard', () => {
    it('never trusts unverified actor headers/body for throttle bucket keying', async () => {
      const guard = Object.create(
        WriteThrottlerGuard.prototype,
      ) as WriteThrottlerGuard & {
        getTracker(req: Record<string, unknown>): Promise<string>;
      };
      const unverified = await guard.getTracker({
        ip: '203.0.113.5',
        headers: { 'x-actor-user-id': 'spoofed-random-id' },
        body: { actorUserId: 'another-spoof' },
      });
      expect(unverified).toBe('ip:203.0.113.5');

      const verified = await guard.getTracker({
        ip: '203.0.113.5',
        actor: { id: 'real-user-1' },
      });
      expect(verified).toBe('user:real-user-1');
    });

    it('identifies public and heavy GET routes for rate limiting', () => {
      expect(
        isPublicOrHeavyReadRequest('GET', '/api/onboarding/public/abc123'),
      ).toBe(true);
      expect(isPublicOrHeavyReadRequest('GET', '/api/bookings/public')).toBe(
        true,
      );
      expect(isPublicOrHeavyReadRequest('GET', '/api/assets/export')).toBe(
        true,
      );
      expect(isPublicOrHeavyReadRequest('GET', '/api/reports/department')).toBe(
        true,
      );
      expect(isPublicOrHeavyReadRequest('GET', '/api/health')).toBe(false);
    });
  });

  describe('NotificationsService', () => {
    it('ANDs types with entity IDs in markReadByEntity instead of ORing them', async () => {
      const updateMany = jest.fn().mockResolvedValue({ count: 1 });
      const prisma = {
        notification: {
          updateMany,
          findMany: jest.fn().mockResolvedValue([]),
          groupBy: jest.fn().mockResolvedValue([]),
        },
      };
      const service = new NotificationsService(
        prisma as never,
        { emitCreated: jest.fn() } as never,
      );

      await service.markReadByEntity('user-1', {
        types: [NotificationType.TICKET_MESSAGE],
        ticketId: 'ticket-99',
      });

      expect(updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          isRead: false,
          type: { in: [NotificationType.TICKET_MESSAGE] },
          OR: [{ ticketId: 'ticket-99' }],
        },
        data: { isRead: true },
      });
    });

    it('swallows post-commit notification DB errors without failing the caller', async () => {
      const prisma = {
        notification: {
          create: jest.fn().mockRejectedValue(new Error('transient db blip')),
        },
      };
      const service = new NotificationsService(
        prisma as never,
        { emitCreated: jest.fn() } as never,
      );
      await expect(
        service.create(
          {
            userId: 'user-1',
            type: NotificationType.TASK_ASSIGNED,
            title: 'Task',
            message: 'Assigned',
          },
          prisma as never,
          { skipEntityCheck: true },
        ),
      ).resolves.toBeNull();
    });
  });

  describe('LetterService ownership enforcement', () => {
    it('blocks an employee from reading another employee’s HR letters', async () => {
      const prisma = {
        letter: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'let-1',
            userId: 'emp-2',
            fileName: 'offer.pdf',
            fileUrl: 'data:application/pdf;base64,JVBERi0=',
          }),
        },
      };
      const service = new LetterService(prisma as never, {} as never);
      await expect(
        service.findFile('let-1', {
          id: 'emp-1',
          role: Role.EMPLOYEE,
          status: EmploymentStatus.PERMANENT,
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.findFile('let-1', {
          id: 'hr-1',
          role: Role.HR,
          status: EmploymentStatus.PERMANENT,
        }),
      ).resolves.toEqual(expect.objectContaining({ id: 'let-1' }));
    });
  });

  describe('AssetsService repair state machine', () => {
    it('blocks reopening a COMPLETED repair', async () => {
      const prisma = {
        repairRecord: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rep-1',
            assetId: 'asset-1',
            status: RepairStatus.COMPLETED,
            asset: {
              id: 'asset-1',
              assetCode: 'IT-LAP-001',
              category: AssetCategory.IT,
            },
          }),
        },
        user: {
          findUnique: jest.fn().mockResolvedValue({ id: 'di-1' }),
        },
      };
      const service = new AssetsService(prisma as never);
      await expect(
        service.updateRepair('rep-1', {
          status: RepairStatus.IN_PROGRESS,
          actorUserId: 'di-1',
          actorRole: Role.DI,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks opening a repair on a RETIRED asset', async () => {
      const prisma = {
        asset: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'asset-1',
            assetCode: 'IT-LAP-001',
            category: AssetCategory.IT,
            status: AssetStatus.RETIRED,
            managedBy: 'DI',
          }),
        },
        user: {
          findUnique: jest.fn().mockResolvedValue({ id: 'di-1' }),
        },
      };
      const service = new AssetsService(prisma as never);
      await expect(
        service.createRepair('asset-1', {
          faultDescription: 'Dead screen',
          repairType: 'INTERNAL',
          actorUserId: 'di-1',
          actorRole: Role.DI,
        } as never),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('AttendanceNotesService atomic Comp-Off guard', () => {
    it('throws ConflictException and skips Comp-Off credit on concurrent decision', async () => {
      const compOffUpsert = jest.fn();
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'hr-1',
            role: Role.HR,
            status: EmploymentStatus.PERMANENT,
          }),
        },
        offDayWorkRequest: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'odw-1',
            userId: 'emp-1',
            date: new Date('2026-12-20T00:00:00.000Z'),
            status: OffDayWorkStatus.PENDING,
            user: { id: 'emp-1', supervisorId: 'hr-1', fullName: 'Emp One' },
          }),
        },
        $transaction: jest.fn(async (cb: (tx: unknown) => unknown) =>
          cb({
            offDayWorkRequest: {
              updateMany: jest.fn().mockResolvedValue({ count: 0 }),
            },
            compOffBalance: { upsert: compOffUpsert },
          }),
        ),
      };
      const service = new AttendanceNotesService(
        prisma as never,
        { safeCreate: jest.fn() } as never,
      );

      await expect(
        service.decideOffDayWork(
          'odw-1',
          { actorUserId: 'hr-1', actorRole: Role.HR },
          'APPROVED',
        ),
      ).rejects.toThrow(ConflictException);
      expect(compOffUpsert).not.toHaveBeenCalled();
    });
  });

  describe('OOXML macro rejection', () => {
    it('rejects macro-enabled .docx/.xlsx archives containing vbaProject.bin', () => {
      const fakeMacroZip = Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from('xl/workbook.xml word/vbaProject.bin', 'latin1'),
      ]);
      expect(() =>
        assertSignature({
          fileName: 'evil.xlsx',
          bytes: fakeMacroZip,
          allowed: ['xlsx'],
        }),
      ).toThrow(BadRequestException);

      const cleanXlsx = Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from('xl/workbook.xml xl/worksheets/sheet1.xml', 'latin1'),
      ]);
      expect(() =>
        assertSignature({
          fileName: 'clean.xlsx',
          bytes: cleanXlsx,
          allowed: ['xlsx'],
        }),
      ).not.toThrow();
    });
  });
});
