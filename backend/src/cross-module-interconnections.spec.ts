import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  HolidayAudience,
  ManagedHolidayType,
  NotificationType,
  Role,
  StaffType,
} from '@prisma/client';
import {
  enumerateColomboDateKeys,
  holidayAudiencesForStaffType,
  holidayMatchesStaffType,
  isTimeOffHolidayType,
} from './common/holiday-audience';
import { HolidaysService } from './holidays/holidays.service';
import { isRealtimeNotification } from './notifications/notifications.realtime';
import { ShiftsService } from './shifts/shifts.service';
import { StaffRequestsService } from './staff-requests/staff-requests.service';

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
        holidayMatchesStaffType(HolidayAudience.ACADEMIC, StaffType.NON_ACADEMIC),
      ).toBe(false);
      expect(
        holidayMatchesStaffType(HolidayAudience.ALL_STAFF, StaffType.NON_ACADEMIC),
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
          findMany: jest.fn().mockResolvedValue([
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
          findUnique: jest.fn().mockResolvedValue({ classroomLeadTimeHours: 0 }),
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
          findUnique: jest.fn().mockResolvedValue({ classroomLeadTimeHours: 0 }),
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
          findUnique: jest.fn().mockResolvedValue({ classroomLeadTimeHours: 0 }),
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

  describe('Real-time notifications coverage', () => {
    it('pushes every NotificationType over Socket.IO', () => {
      for (const type of Object.values(NotificationType)) {
        expect(isRealtimeNotification(type)).toBe(true);
      }
    });
  });
});
