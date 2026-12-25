import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  BookingReasonType,
  BookingType,
  HolidayAudience,
  ManagedHolidayType,
  NotificationType,
  OnboardingStatus,
  Role,
  StaffType,
  TicketCategory,
} from '@prisma/client';
import { readFileSync } from 'fs';
import { join } from 'path';
import { BookingsService } from './bookings/bookings.service';
import {
  colomboDateKeyForInstant,
  enumerateColomboDateKeys,
  holidayAudiencesForStaffType,
  holidayMatchesStaffType,
  isTimeOffHolidayType,
} from './common/holiday-audience';
import { HolidaysService } from './holidays/holidays.service';
import { isRealtimeNotification } from './notifications/notifications.realtime';
import { NotificationsService } from './notifications/notifications.service';
import { OnboardingService } from './onboarding/onboarding.service';
import { ShiftsService } from './shifts/shifts.service';
import { StaffRequestsService } from './staff-requests/staff-requests.service';
import { TicketsService } from './tickets/tickets.service';

describe('Cross-module interconnections', () => {
  describe('Holiday audience & multi-day date enumeration', () => {
    it('matches staffType audiences and excludes EVENT from time-off holidays', () => {
      expect(holidayAudiencesForStaffType(StaffType.ACADEMIC)).toEqual([
        HolidayAudience.ALL_STAFF,
        HolidayAudience.ACADEMIC,
      ]);
      expect(holidayAudiencesForStaffType(StaffType.NON_ACADEMIC)).toEqual([
        HolidayAudience.ALL_STAFF,
        HolidayAudience.NON_ACADEMIC,
      ]);
      expect(
        holidayMatchesStaffType(
          HolidayAudience.ACADEMIC,
          StaffType.NON_ACADEMIC,
        ),
      ).toBe(false);
      expect(
        holidayMatchesStaffType(
          HolidayAudience.ALL_STAFF,
          StaffType.NON_ACADEMIC,
        ),
      ).toBe(true);
      expect(isTimeOffHolidayType(ManagedHolidayType.EVENT)).toBe(false);
      expect(isTimeOffHolidayType(ManagedHolidayType.COMPANY_DECLARED)).toBe(
        true,
      );
    });

    it('enumerates every Colombo calendar day across a multi-day booking range', () => {
      const start = new Date('2026-12-28T09:00:00+05:30');
      const end = new Date('2026-12-30T17:00:00+05:30');
      expect(enumerateColomboDateKeys(start, end)).toEqual([
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
      ]);
    });

    it('blocks multi-day bookings when an intermediate day is a booking-closed holiday', async () => {
      const prisma = {
        managedHoliday: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { date: new Date('2026-12-29T00:00:00.000Z') },
            ]),
        },
      };
      const service = new HolidaysService(prisma as never);
      await expect(
        service.assertRangesBookable(
          [
            {
              start: new Date('2026-12-28T09:00:00+05:30'),
              end: new Date('2026-12-30T17:00:00+05:30'),
            },
          ],
          StaffType.NON_ACADEMIC,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('HR Meeting ↔ Holidays & Availability', () => {
    it('blocks HR meeting creation when the date is marked as a campus holiday', async () => {
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            firstName: 'Kasun',
            lastName: 'Perera',
            fullName: 'Kasun Perera',
            employeeId: '167',
            email: 'kasun@scot.lk',
            designation: 'Lecturer',
            joinedAt: new Date('2024-01-01'),
            status: 'PERMANENT',
            role: Role.EMPLOYEE,
            staffType: StaffType.ACADEMIC,
            supervisorId: 'hod-1',
            departmentId: 'dept-1',
            department: { id: 'dept-1', name: 'Engineering' },
            shift: { offDays: [2, 3] },
            workSchedules: [],
          }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'hr-1',
            email: 'sheran@scot.lk',
          }),
        },
        classroom: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'room-1',
            name: 'Boardroom',
          }),
        },
        systemSettings: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ classroomLeadTimeHours: 0 }),
        },
      };
      const holidays = {
        findHolidayForDate: jest.fn().mockResolvedValue({
          name: 'Campus Founder Day',
          disableBooking: true,
          type: ManagedHolidayType.COMPANY_DECLARED,
        }),
      };

      const service = new StaffRequestsService(
        prisma as never,
        {} as never,
        {} as never,
        holidays as never,
      );

      await expect(
        service.createHrMeeting({
          userId: 'emp-1',
          meetingDate: '2027-05-15',
          meetingTime: '10:00',
          meetingEndTime: '11:00',
          reason: 'Discuss resignation notice period',
        }),
      ).rejects.toThrow(
        new BadRequestException(
          'HR meetings cannot be booked on 2027-05-15 (Campus Founder Day). Choose a working day.',
        ),
      );
    });

    it('marks all Boardroom availability slots unavailable with blockedReason on a holiday', async () => {
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            role: Role.EMPLOYEE,
            status: 'PERMANENT',
            staffType: StaffType.NON_ACADEMIC,
            departmentId: 'dept-1',
            isSystemAdmin: false,
            firstName: 'Kasun',
            lastName: 'Perera',
            fullName: 'Kasun Perera',
          }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'hr-1',
            email: 'sheran@scot.lk',
          }),
        },
        classroom: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'room-1',
            name: 'Boardroom',
          }),
        },
        systemSettings: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ classroomLeadTimeHours: 0 }),
        },
        leaveRequest: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        booking: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const holidays = {
        findHolidayForDate: jest.fn().mockResolvedValue({
          name: 'Christmas Day',
          disableBooking: true,
          type: ManagedHolidayType.PUBLIC_HOLIDAY,
        }),
      };

      const service = new StaffRequestsService(
        prisma as never,
        {} as never,
        {} as never,
        holidays as never,
      );

      const res = await service.boardroomAvailability('emp-1', '2027-12-25');
      expect(res.blockedReason).toContain('Christmas Day');
      expect(res.slots.every((s) => !s.available)).toBe(true);
    });

    it('rejects HR meeting when a participant is on approved full-day leave', async () => {
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            firstName: 'Kasun',
            lastName: 'Perera',
            fullName: 'Kasun Perera',
            employeeId: '167',
            email: 'kasun@scot.lk',
            designation: 'Lecturer',
            joinedAt: new Date('2024-01-01'),
            status: 'PERMANENT',
            role: Role.EMPLOYEE,
            staffType: StaffType.NON_ACADEMIC,
            supervisorId: 'hod-1',
            departmentId: 'dept-1',
            department: { id: 'dept-1', name: 'Engineering' },
            shift: { offDays: [6, 7] },
            workSchedules: [],
          }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'hr-1',
            email: 'sheran@scot.lk',
          }),
        },
        classroom: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'room-1',
            name: 'Boardroom',
          }),
        },
        systemSettings: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ classroomLeadTimeHours: 0 }),
        },
        leaveRequest: {
          findFirst: jest.fn().mockResolvedValue({
            userId: 'hr-1',
            user: {
              firstName: 'Sheran',
              lastName: 'Silva',
              fullName: 'Sheran Silva',
            },
          }),
        },
      };
      const holidays = {
        findHolidayForDate: jest.fn().mockResolvedValue(null),
      };

      const service = new StaffRequestsService(
        prisma as never,
        {} as never,
        {} as never,
        holidays as never,
      );

      await expect(
        service.createHrMeeting({
          userId: 'emp-1',
          meetingDate: '2027-06-10',
          meetingTime: '10:00',
          meetingEndTime: '11:00',
          reason: 'Career discussion',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Shift ↔ StaffType compatibility', () => {
    it('rejects assigning an ACADEMIC-only shift to NON_ACADEMIC staff', async () => {
      const prisma = {
        shift: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'shift-acad',
            name: 'Academic Shift',
            staffType: 'ACADEMIC',
            isActive: true,
          }),
        },
      };
      const service = new ShiftsService(prisma as never);
      await expect(
        service.assertAssignableShift('shift-acad', StaffType.NON_ACADEMIC),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Real-time notifications & tab bell coverage', () => {
    it('pushes every NotificationType over Socket.IO', () => {
      for (const type of Object.values(NotificationType)) {
        expect(isRealtimeNotification(type)).toBe(true);
      }
    });

    it('emits committed transactional notifications live via NotificationsService.emitLive', () => {
      const gateway = { emitCreated: jest.fn() };
      const service = new NotificationsService({} as never, gateway as never);
      const rows = [
        {
          id: 'n-1',
          userId: 'u-1',
          type: NotificationType.QUEUE_NEXT,
          createdAt: new Date(),
        },
        {
          id: 'n-2',
          userId: 'u-2',
          type: NotificationType.QUEUE_UPDATED,
          createdAt: new Date(),
        },
      ];
      service.emitLive(rows);
      expect(gateway.emitCreated).toHaveBeenCalledTimes(2);
      expect(gateway.emitCreated).toHaveBeenNthCalledWith(1, rows[0]);
      expect(gateway.emitCreated).toHaveBeenNthCalledWith(2, rows[1]);
    });

    it('notifies DI and supervisor on new IT tickets and pushes queue notices live', async () => {
      const queueNotice = {
        id: 'qn-1',
        userId: 'emp-1',
        type: NotificationType.QUEUE_NEXT,
        createdAt: new Date(),
      };
      const ticketDetail = {
        id: 't-1',
        ticketNo: 'IT-0001',
        title: 'Projector not turning on',
        status: 'OPEN',
        createdById: 'emp-1',
        createdBy: { id: 'emp-1', role: Role.EMPLOYEE },
        assignees: [],
        feedbacks: [],
        messages: [],
      };
      const tx = {
        ticket: {
          create: jest.fn().mockResolvedValue({ id: 't-1' }),
        },
      };
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            fullName: 'Kasun Perera',
            firstName: 'Kasun',
            lastName: 'Perera',
            role: Role.EMPLOYEE,
            supervisorId: 'hod-1',
            departmentId: 'dept-1',
          }),
          findMany: jest.fn().mockResolvedValue([{ id: 'di-1' }]),
        },
        ticket: {
          findFirst: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
          findUniqueOrThrow: jest.fn().mockResolvedValue(ticketDetail),
        },
        ticketMessage: {
          groupBy: jest.fn().mockResolvedValue([]),
          findMany: jest.fn().mockResolvedValue([]),
        },
        ticketReadState: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
      };
      const notifications = {
        createMany: jest.fn().mockResolvedValue([]),
        emitLive: jest.fn(),
      };
      const queue = {
        resetIfNeeded: jest.fn().mockResolvedValue([]),
        enqueueNew: jest
          .fn()
          .mockResolvedValue({ queueNumber: 1, notifications: [queueNotice] }),
      };
      const gateway = { emitToUsers: jest.fn() };
      const ticketsService = new TicketsService(
        prisma as never,
        {} as never,
        notifications as never,
        queue as never,
        gateway as never,
      );

      await ticketsService.create({
        createdById: 'emp-1',
        actorRole: Role.EMPLOYEE,
        title: 'Projector not turning on',
        description: 'Room 101 HDMI projector has no power.',
        category: TicketCategory.HARDWARE,
      });

      expect(notifications.emitLive).toHaveBeenCalledWith([queueNotice]);
      expect(notifications.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'di-1',
            type: NotificationType.TICKET_OPENED,
            ticketId: 't-1',
          }),
          expect.objectContaining({
            userId: 'hod-1',
            type: NotificationType.TICKET_OPENED,
            ticketId: 't-1',
          }),
        ]),
      );
    });

    it('notifies Admin & Logistics and booked-for staff on new bookings', async () => {
      const bookingRow = {
        id: 'bk-1',
        type: BookingType.CLASSROOM,
        startDateTime: new Date('2027-07-10T04:00:00.000Z'),
        endDateTime: new Date('2027-07-10T05:00:00.000Z'),
        classroom: { name: 'Room 101', location: 'Building 01' },
        facilityType: null,
        user: { id: 'emp-1', department: { id: 'dept-1', name: 'IT' } },
        bookedFor: [],
        linkedFacilities: [],
      };
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'emp-1',
            status: 'PERMANENT',
            staffType: StaffType.ACADEMIC,
            fullName: 'Kasun Perera',
            firstName: 'Kasun',
            lastName: 'Perera',
          }),
          findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]),
        },
        resignationRequest: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        leaveRequest: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        $transaction: jest.fn().mockResolvedValue([bookingRow]),
      };
      const holidays = {
        assertRangesBookable: jest.fn().mockResolvedValue(undefined),
      };
      const notifications = {
        createMany: jest.fn().mockResolvedValue([]),
      };
      const bookingsService = new BookingsService(
        prisma as never,
        holidays as never,
        notifications as never,
      );

      await bookingsService.create({
        type: BookingType.CLASSROOM,
        userId: 'emp-1',
        classroomId: 'room-1',
        startDateTime: '2027-07-10T09:30:00+05:30',
        endDateTime: '2027-07-10T10:30:00+05:30',
        reasonType: BookingReasonType.LECTURE,
        bookedForUserIds: ['emp-2'],
      });

      expect(notifications.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'emp-2',
            type: NotificationType.BOOKING_CREATED,
          }),
          expect.objectContaining({
            userId: 'admin-1',
            type: NotificationType.BOOKING_CREATED,
          }),
        ]),
      );
    });

    it('declares every Prisma NotificationType in frontend notifications.ts so none miss tab bell routing', () => {
      const frontendNotifications = readFileSync(
        join(__dirname, '..', '..', 'frontend', 'lib', 'notifications.ts'),
        'utf8',
      );
      for (const type of Object.values(NotificationType)) {
        expect(frontendNotifications).toContain(`"${type}"`);
      }
    });
  });

  describe('Onboarding submission lock, joining-date enroll gate & full delete', () => {
    const validToken = 'b'.repeat(32);

    it('locks the onboarding form after submission so candidates cannot edit or resubmit', async () => {
      const prisma = {
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'cand-1',
            token: validToken,
            status: OnboardingStatus.SUBMITTED,
            expectedName: 'Nimal',
            expectedEmail: 'nimal@example.com',
            joiningDate: new Date('2027-02-01T00:00:00.000Z'),
            firstName: 'Nimal',
            lastName: 'Silva',
            fullName: 'Nimal Silva',
            dateOfBirth: new Date('1998-05-10T00:00:00.000Z'),
            profileData: { nic: '981234567V' },
            submittedAt: new Date(),
            confirmedAt: null,
            createdAt: new Date(),
          }),
        },
        onboardingDocument: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const settings = {
        get: jest.fn().mockResolvedValue({ maxDocumentSizeMB: 5 }),
        getUploadLimits: jest.fn().mockResolvedValue({
          maxPhotoSizeMB: 2,
          maxDocumentSizeMB: 5,
        }),
      };
      const service = new OnboardingService(
        prisma as never,
        settings as never,
        {} as never,
        {} as never,
      );

      const view = await service.publicInvite(validToken);
      expect(view.open).toBe(false);

      await expect(service.completePublic(validToken)).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.savePublicProfile(validToken, {
          firstName: 'Nimal',
          lastName: 'Silva',
          fullName: 'Nimal Silva',
          dateOfBirth: '1998-05-10',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects onboarding invite creation when joining date is less than 15 days ahead', async () => {
      const tooSoon = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const joiningKey = colomboDateKeyForInstant(tooSoon);
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'hr-1',
            role: Role.HR,
            departmentId: null,
          }),
        },
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        service.createInvite({
          actorUserId: 'hr-1',
          actorRole: Role.HR,
          joiningDate: joiningKey,
          departmentId: 'dept-1',
          designation: 'Lecturer Grade 1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks HR enrollment before or after the joining date', async () => {
      const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const joiningKey = colomboDateKeyForInstant(tomorrow);
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'hr-1',
            role: Role.HR,
            departmentId: null,
          }),
        },
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'cand-2',
            status: OnboardingStatus.CONFIRMED,
            hodItSubmittedAt: new Date(),
            hodAdminSubmittedAt: new Date(),
            itReadyAt: new Date(),
            adminReadyAt: new Date(),
            joiningDate: new Date(`${joiningKey}T00:00:00.000Z`),
          }),
        },
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        service.enroll('cand-2', {
          actorUserId: 'hr-1',
          actorRole: Role.HR,
          email: 'nimal@scot.lk',
        } as never),
      ).rejects.toThrow(
        new BadRequestException(
          `Employee can only be enrolled on their joining date (${joiningKey}).`,
        ),
      );
    });

    it('enforces sequential HOD Requirements -> IT Ready -> Admin Ready -> Enroll order', async () => {
      const todayKey = colomboDateKeyForInstant(new Date());
      const prisma = {
        user: {
          findUnique: jest
            .fn()
            .mockImplementation(
              ({
                where: { id },
              }: {
                where: { id?: string; email?: string };
              }) => {
                if (!id) return Promise.resolve(null);
                if (id === 'admin-1') {
                  return Promise.resolve({
                    id: 'admin-1',
                    role: Role.ADMIN_LOGISTICS,
                    departmentId: null,
                  });
                }
                if (id === 'di-1') {
                  return Promise.resolve({
                    id: 'di-1',
                    role: Role.DI,
                    departmentId: null,
                  });
                }
                return Promise.resolve({
                  id: 'hr-1',
                  role: Role.HR,
                  departmentId: null,
                });
              },
            ),
          findMany: jest.fn().mockResolvedValue([]),
        },
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'cand-seq',
            status: OnboardingStatus.CONFIRMED,
            hodItSubmittedAt: null,
            hodAdminSubmittedAt: null,
            itReadyAt: null,
            adminReadyAt: null,
            joiningDate: new Date(`${todayKey}T00:00:00.000Z`),
          }),
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
      );

      // DI cannot mark IT ready before HOD submits IT requirements
      await expect(
        service.markItReady('cand-seq', {
          actorUserId: 'di-1',
          actorRole: Role.DI,
          scotEmail: 'new.staff@scot.lk',
          items: [{ name: '4P cores Laptop', quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);

      // Admin cannot mark ready before IT finishes
      await expect(
        service.markAdminReady('cand-seq', {
          actorUserId: 'admin-1',
          actorRole: Role.ADMIN_LOGISTICS,
          items: [{ name: 'Table', quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);

      // HR cannot enroll before HOD, IT & Admin finish
      await expect(
        service.enroll('cand-seq', {
          actorUserId: 'hr-1',
          actorRole: Role.HR,
          email: 'new.staff@scot.lk',
        } as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('marks HOD submission late when submitted after HR confirmation day and notifies DI & HR', async () => {
      const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const detailRow = {
        id: 'cand-hod',
        token: 'd'.repeat(32),
        status: OnboardingStatus.CONFIRMED,
        expectedName: 'Amal',
        expectedEmail: 'amal@gmail.com',
        joiningDate: new Date('2027-03-01T00:00:00.000Z'),
        employeeId: '210',
        departmentId: 'dept-1',
        department: { id: 'dept-1', name: 'Engineering', code: 'ENG' },
        designation: 'Lecturer Grade 1',
        hodUserId: 'hod-1',
        hodUser: {
          id: 'hod-1',
          fullName: 'Dr. Silva',
          firstName: 'Dr.',
          lastName: 'Silva',
          email: 'hod@scot.lk',
        },
        hodItRequestedItems: ['4P cores Laptop', 'Wireless Mouse'],
        hodItSubmittedAt: new Date(),
        hodAdminRequestedItems: null,
        hodAdminSubmittedAt: null,
        notes: null,
        firstName: 'Amal',
        lastName: 'Fernando',
        fullName: 'Amal Fernando',
        dateOfBirth: new Date('1996-03-15T00:00:00.000Z'),
        profileData: null,
        scotEmail: null,
        itReadyAt: null,
        itReadyBy: null,
        itPreparationItems: null,
        adminReadyAt: null,
        adminReadyBy: null,
        adminPreparationItems: null,
        submittedAt: yesterday,
        confirmedAt: yesterday,
        enrolledAt: null,
        cancelledAt: null,
        createdAt: yesterday,
        updatedAt: new Date(),
        enrolledUserId: null,
        createdBy: {
          id: 'hr-1',
          fullName: 'HR',
          firstName: 'HR',
          lastName: null,
        },
        enrolledUser: null,
        documents: [],
        assetHolds: [],
      };
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'hod-1',
            role: Role.HOD,
            departmentId: 'dept-1',
          }),
          findMany: jest.fn().mockResolvedValue([
            { id: 'di-1', role: Role.DI },
            { id: 'hr-1', role: Role.HR },
          ]),
        },
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValueOnce({
            id: 'cand-hod',
            status: OnboardingStatus.CONFIRMED,
            hodUserId: 'hod-1',
            departmentId: 'dept-1',
            hodItSubmittedAt: null,
            confirmedAt: yesterday,
            firstName: 'Amal',
            lastName: 'Fernando',
            fullName: 'Amal Fernando',
            expectedName: 'Amal',
          }),
          update: jest.fn().mockResolvedValue(detailRow),
        },
      };
      const notifications = {
        createMany: jest.fn().mockResolvedValue([]),
        safeCreateMany: jest.fn().mockResolvedValue([]),
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        notifications as never,
        {} as never,
      );

      const res = await service.submitHodItRequirements('cand-hod', {
        actorUserId: 'hod-1',
        actorRole: Role.HOD,
        items: ['4P cores Laptop', 'Wireless Mouse'],
      });

      expect(res.hodItLate).toBe(true);
      expect(res.hodItRequestedItems).toEqual([
        '4P cores Laptop',
        'Wireless Mouse',
      ]);
      expect(notifications.safeCreateMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'di-1',
            type: NotificationType.ONBOARDING_CONFIRMED,
          }),
          expect.objectContaining({
            userId: 'hr-1',
            type: NotificationType.ONBOARDING_CONFIRMED,
          }),
        ]),
        expect.objectContaining({ skipEntityCheck: true }),
      );
    });

    it('records IT SCOT email + assets and notifies Admin & HR in one batched call', async () => {
      const detailRow = {
        id: 'cand-it',
        token: 'c'.repeat(32),
        status: OnboardingStatus.CONFIRMED,
        expectedName: 'Kasun',
        expectedEmail: 'kasun@gmail.com',
        joiningDate: new Date('2027-02-01T00:00:00.000Z'),
        employeeId: '201',
        departmentId: 'dept-1',
        department: { id: 'dept-1', name: 'Engineering', code: 'ENG' },
        designation: 'Lecturer Grade 2',
        hodUserId: 'hod-1',
        hodUser: null,
        hodItRequestedItems: ['Dell Laptop'],
        hodItSubmittedAt: new Date(),
        hodAdminRequestedItems: ['Table'],
        hodAdminSubmittedAt: new Date(),
        notes: null,
        firstName: 'Kasun',
        lastName: 'Perera',
        fullName: 'Kasun Perera',
        dateOfBirth: new Date('1998-05-10T00:00:00.000Z'),
        profileData: null,
        scotEmail: 'kasun.p@scot.lk',
        itReadyAt: new Date(),
        itReadyBy: {
          id: 'di-1',
          fullName: 'IT Admin',
          firstName: 'IT',
          lastName: 'Admin',
        },
        itPreparationItems: [
          { name: 'Dell Laptop', serialNumber: 'SN-100', quantity: 1 },
        ],
        adminReadyAt: null,
        adminReadyBy: null,
        adminPreparationItems: null,
        submittedAt: new Date(),
        confirmedAt: new Date(),
        enrolledAt: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        enrolledUserId: null,
        createdBy: {
          id: 'hr-1',
          fullName: 'HR',
          firstName: 'HR',
          lastName: null,
        },
        enrolledUser: null,
        documents: [],
        assetHolds: [],
      };
      const tx = {
        onboardingCandidate: {
          update: jest.fn().mockResolvedValue(detailRow),
        },
      };
      const prisma = {
        user: {
          findUnique: jest
            .fn()
            .mockImplementation(
              ({ where }: { where: { id?: string; email?: string } }) => {
                if (where.id === 'di-1') {
                  return Promise.resolve({
                    id: 'di-1',
                    role: Role.DI,
                    departmentId: null,
                  });
                }
                return Promise.resolve(null);
              },
            ),
          findMany: jest.fn().mockResolvedValue([
            { id: 'admin-1', role: Role.ADMIN_LOGISTICS },
            { id: 'hr-1', role: Role.HR },
          ]),
        },
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValueOnce({
            id: 'cand-it',
            status: OnboardingStatus.CONFIRMED,
            firstName: 'Kasun',
            lastName: 'Perera',
            fullName: 'Kasun Perera',
            expectedName: 'Kasun',
            hodItSubmittedAt: new Date(),
            itReadyAt: null,
            joiningDate: new Date('2027-02-01T00:00:00.000Z'),
          }),
          findFirst: jest.fn().mockResolvedValue(null),
        },
        $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
      };
      const notifications = {
        createMany: jest.fn().mockResolvedValue([]),
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        notifications as never,
        {} as never,
      );

      const res = await service.markItReady('cand-it', {
        actorUserId: 'di-1',
        actorRole: Role.DI,
        scotEmail: 'kasun.p@scot.lk',
        items: [{ name: 'Dell Laptop', serialNumber: 'SN-100', quantity: 1 }],
      });

      expect(res.scotEmail).toBe('kasun.p@scot.lk');
      expect(res.progressPercent).toBe(70);
      expect(notifications.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'admin-1',
            type: NotificationType.ONBOARDING_ASSETS_READY,
          }),
          expect.objectContaining({
            userId: 'hr-1',
            type: NotificationType.ONBOARDING_ASSETS_READY,
          }),
        ]),
        prisma,
        { skipEntityCheck: true },
      );
    });

    it('permanently deletes a non-enrolled candidate record and clears linked notifications', async () => {
      const tx = {
        notification: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
        onboardingCandidate: { delete: jest.fn().mockResolvedValue({}) },
      };
      const prisma = {
        user: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: 'hr-1', role: Role.HR }),
        },
        onboardingCandidate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'cand-3',
            status: OnboardingStatus.CONFIRMED,
          }),
        },
        onboardingAssetHold: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
      };
      const service = new OnboardingService(
        prisma as never,
        {} as never,
        {} as never,
        {} as never,
      );

      const result = await service.remove('cand-3', 'hr-1', Role.HR);
      expect(result).toEqual({ deleted: true, id: 'cand-3' });
      expect(tx.notification.deleteMany).toHaveBeenCalledWith({
        where: { onboardingCandidateId: 'cand-3' },
      });
      expect(tx.onboardingCandidate.delete).toHaveBeenCalledWith({
        where: { id: 'cand-3' },
      });
    });
  });

  describe('DI & HR holiday management permissions', () => {
    it('allows DI to create, update, and delete campus holidays while blocking regular employees', async () => {
      const now = new Date('2026-12-25T06:00:00.000Z');
      const holidayRow = {
        id: 'hol-1',
        date: new Date('2026-12-31T00:00:00.000Z'),
        name: 'Campus Day',
        type: ManagedHolidayType.COMPANY_DECLARED,
        audience: HolidayAudience.ALL_STAFF,
        disableBooking: true,
        note: null,
        createdById: 'di-1',
        createdAt: now,
        updatedAt: now,
        createdBy: {
          id: 'di-1',
          fullName: 'Digital Infrastructure',
          firstName: 'Digital',
          lastName: 'Infrastructure',
        },
      };
      const prisma = {
        user: {
          findUnique: jest.fn(({ where: { id } }: { where: { id: string } }) =>
            Promise.resolve(
              id === 'di-1'
                ? { id: 'di-1', role: Role.DI, status: 'PERMANENT' }
                : { id: 'emp-1', role: Role.EMPLOYEE, status: 'PERMANENT' },
            ),
          ),
        },
        managedHoliday: {
          create: jest.fn().mockResolvedValue(holidayRow),
          findUnique: jest.fn().mockResolvedValue({ id: 'hol-1' }),
          update: jest.fn().mockResolvedValue({
            ...holidayRow,
            disableBooking: false,
          }),
          delete: jest.fn().mockResolvedValue({ id: 'hol-1' }),
        },
      };
      const service = new HolidaysService(prisma as never);

      const created = await service.create({
        actorRole: Role.DI,
        actorUserId: 'di-1',
        date: '2026-12-31',
        name: 'Campus Day',
        type: ManagedHolidayType.COMPANY_DECLARED,
        audience: HolidayAudience.ALL_STAFF,
        disableBooking: true,
      });
      expect(created.id).toBe('hol-1');

      const updated = await service.update('hol-1', {
        actorRole: Role.DI,
        actorUserId: 'di-1',
        disableBooking: false,
      });
      expect(updated.disableBooking).toBe(false);

      const removed = await service.remove('hol-1', Role.DI, 'di-1');
      expect(removed).toEqual({ ok: true });

      await expect(
        service.create({
          actorRole: Role.EMPLOYEE,
          actorUserId: 'emp-1',
          date: '2026-12-31',
          name: 'Unauthorized',
          type: ManagedHolidayType.COMPANY_DECLARED,
          audience: HolidayAudience.ALL_STAFF,
          disableBooking: false,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
