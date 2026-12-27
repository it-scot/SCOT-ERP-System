import {
  BadRequestException,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AnnualLeaveSubmissionStatus,
  NotificationType,
  Role,
  StaffType,
} from '@prisma/client';
import { AnnualLeaveSubmissionController } from './annual-leave-submission.controller';
import {
  computeAnnualLeaveQuarters,
  defaultAnnualSubmissionDeadline,
  describeAnnualEntitlement,
  maxConsecutiveDates,
  subtractOneCalendarMonth,
  validateAnnualLeaveDates,
  validateQuarterChangeDates,
} from './annual-leave-submission.rules';
import { AnnualLeaveSubmissionService } from './annual-leave-submission.service';
import { LeaveRequestsController } from './leave-requests.controller';
import { LeaveRequestsService } from './leave-requests.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Annual Leave Submission — Rules & Service', () => {
  describe('defaultAnnualSubmissionDeadline & maxConsecutiveDates', () => {
    it('defaults deadline to end of 2nd week of December of previous year', () => {
      expect(defaultAnnualSubmissionDeadline(2027)).toBe('2026-12-14');
      expect(defaultAnnualSubmissionDeadline(2028)).toBe('2027-12-14');
    });

    it('counts longest consecutive calendar day run accurately', () => {
      expect(
        maxConsecutiveDates([
          '2027-03-01',
          '2027-03-02',
          '2027-03-03',
          '2027-03-10',
          '2027-03-11',
        ]),
      ).toBe(3);
    });
  });

  describe('validateAnnualLeaveDates', () => {
    // All days Mon–Sun marked working so we can test 11 consecutive calendar days cleanly
    const allWorkingSchedules = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      isWorking: true,
    }));

    it('allows valid working dates within entitlement and <= 10 consecutive days', () => {
      // Tue-Thu (Apr 6-8) -> no adjacent weekends/holidays -> streak = 3, leave count = 3
      const result = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-04-06', '2027-04-07', '2027-04-08'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.dates).toEqual([
          '2027-04-06',
          '2027-04-07',
          '2027-04-08',
        ]);
        expect(result.maxConsecutive).toBe(3);
      }
    });

    it('includes off days before, between, and after selection for both non-academic (Sat-Sun) and academic (Tue-Wed) shifts', () => {
      // Non-academic (Sat-Sun off): Mon-Fri Jul 5-9
      // Before: Sat-Sun (2) + Selected: Mon-Fri (5) + After: Sat-Sun (2) = 9-day streak, 5 leave days
      const nonAcademicWeek = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: [
          '2027-07-05',
          '2027-07-06',
          '2027-07-07',
          '2027-07-08',
          '2027-07-09',
        ],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(nonAcademicWeek.ok).toBe(true);
      if (nonAcademicWeek.ok) {
        expect(nonAcademicWeek.dates).toHaveLength(5);
        expect(nonAcademicWeek.maxConsecutive).toBe(9);
      }

      // Academic (Tue-Wed off): Thu-Mon Jul 8-12
      // Before: Tue-Wed (2) + Selected: Thu-Mon (5) + After: Tue-Wed (2) = 9-day streak, 5 leave days
      const academicSchedules = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
        dayOfWeek,
        isWorking: dayOfWeek !== 2 && dayOfWeek !== 3,
      }));
      const academicWeek = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: [
          '2027-07-08',
          '2027-07-09',
          '2027-07-10',
          '2027-07-11',
          '2027-07-12',
        ],
        entitledDays: 14,
        staffType: StaffType.ACADEMIC,
        schedules: academicSchedules,
      });
      expect(academicWeek.ok).toBe(true);
      if (academicWeek.ok) {
        expect(academicWeek.dates).toHaveLength(5);
        expect(academicWeek.maxConsecutive).toBe(9);
      }
    });

    it('blocks selecting extra days after Mon-Fri when expanded streak exceeds 10 days', () => {
      // Non-academic (Sat-Sun off): Mon-Fri (Jul 5-9) + Mon-Tue (Jul 12-13)
      // Before: Sat-Sun (2) + Mon-Fri (5) + Sat-Sun (2) + Mon-Tue (2) = 11-day streak -> blocked
      const overTen = [
        '2027-07-05',
        '2027-07-06',
        '2027-07-07',
        '2027-07-08',
        '2027-07-09',
        '2027-07-12',
        '2027-07-13',
      ];
      const result = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: overTen,
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(
          /10 consecutive days \(longest selection: 11 days\)/i,
        );
      }
    });

    it('includes intervening & adjacent weekend in streak (10) while keeping leave count at working days only (6)', () => {
      // Non-academic (Sat-Sun off): Fri Jul 9 + Mon-Fri Jul 12-16
      // Fri (1) + Sat-Sun (2) + Mon-Fri (5) + Sat-Sun after (2) = 10-day streak -> allowed, 6 leave days
      const sixWorkingDays = [
        '2027-07-09',
        '2027-07-12',
        '2027-07-13',
        '2027-07-14',
        '2027-07-15',
        '2027-07-16',
      ];
      const result = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: sixWorkingDays,
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.dates).toHaveLength(6);
        expect(result.maxConsecutive).toBe(10);
      }
    });

    it('blocks exceeding entitlement', () => {
      const result = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: [
          '2027-02-01',
          '2027-02-02',
          '2027-02-03',
          '2027-03-01',
          '2027-03-02',
        ],
        entitledDays: 4,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(
          /exceed your 2027 annual leave entitlement/i,
        );
      }
    });

    it('blocks statutory holidays and HR managed holidays', () => {
      // 2027-05-19 is Vesak Full Moon Poya (statutory); 2027-07-06 is HR managed holiday
      const managed = new Set(['2027-07-06']);
      const resPoya = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-05-19'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(resPoya.ok).toBe(false);
      if (!resPoya.ok) {
        expect(resPoya.error).toMatch(/holiday or non-working day/i);
      }

      const resHoliday = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-07-06'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        managedHolidayKeys: managed,
      });
      expect(resHoliday.ok).toBe(false);
      if (!resHoliday.ok) {
        expect(resHoliday.error).toMatch(/holiday or non-working day/i);
      }
    });

    it('includes intervening & adjacent Poya & company holidays in streak without deducting from leave count', () => {
      // May 2027: Sat-Sun (May 15-16) + Mon May 17 (Id-Ul-Allah) + Tue May 18 (selected)
      // + Wed-Thu May 19-20 (Vesak) + Fri May 21 (selected) + Sat-Sun (May 22-23)
      // -> streak is 9 calendar days (May 15..23), leave count is 2 working days
      const poyaSpan = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-05-18', '2027-05-21'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
      });
      expect(poyaSpan.ok).toBe(true);
      if (poyaSpan.ok) {
        expect(poyaSpan.dates).toHaveLength(2);
        expect(poyaSpan.maxConsecutive).toBe(9);
      }

      // Company holiday on Wed Jul 7 between Mon-Tue (Jul 5-6) and Thu-Fri (Jul 8-9)
      // plus weekends before (Jul 3-4) and after (Jul 10-11)
      // -> streak is 9 calendar days (Jul 3..11), leave count is 4 working days
      const companySpan = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-07-05', '2027-07-06', '2027-07-08', '2027-07-09'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        managedHolidayKeys: new Set(['2027-07-07']),
      });
      expect(companySpan.ok).toBe(true);
      if (companySpan.ok) {
        expect(companySpan.dates).toHaveLength(4);
        expect(companySpan.maxConsecutive).toBe(9);
      }
    });

    it('blocks HR non-leave months and specific non-leave dates', () => {
      const monthBlocked = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-08-10', '2027-08-11'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        blockedMonths: [8],
      });
      expect(monthBlocked.ok).toBe(false);
      if (!monthBlocked.ok) {
        expect(monthBlocked.error).toMatch(
          /August is marked by HR as a non-leave period/i,
        );
      }

      const dateBlocked = validateAnnualLeaveDates({
        targetYear: 2027,
        dates: ['2027-07-19', '2027-07-20'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        blockedDates: ['2027-07-20'],
      });
      expect(dateBlocked.ok).toBe(false);
      if (!dateBlocked.ok) {
        expect(dateBlocked.error).toMatch(
          /2027-07-20 is marked by HR as a non-leave date/i,
        );
      }
    });
  });

  describe('Planned quarters, 1-month reminder date, joining-quarter entitlement, and 1-time quarter change', () => {
    it('computes joining-quarter entitlement for year 2 and 14 days for year >= 3', () => {
      expect(
        describeAnnualEntitlement(new Date('2026-02-10T00:00:00Z'), 2027)
          .entitledDays,
      ).toBe(14);
      expect(
        describeAnnualEntitlement(new Date('2026-05-10T00:00:00Z'), 2027)
          .entitledDays,
      ).toBe(10);
      expect(
        describeAnnualEntitlement(new Date('2026-08-10T00:00:00Z'), 2027)
          .entitledDays,
      ).toBe(7);
      expect(
        describeAnnualEntitlement(new Date('2026-11-10T00:00:00Z'), 2027)
          .entitledDays,
      ).toBe(4);
      expect(
        describeAnnualEntitlement(new Date('2024-11-10T00:00:00Z'), 2027)
          .entitledDays,
      ).toBe(14);
    });

    it('groups Disitha example (July 19-23, Sept 20-24, Dec 14-17) into 3 quarters with 1-month-prior reminders', () => {
      expect(subtractOneCalendarMonth('2027-07-19')).toBe('2027-06-19');
      expect(subtractOneCalendarMonth('2027-09-20')).toBe('2027-08-20');
      expect(subtractOneCalendarMonth('2027-03-31')).toBe('2027-02-28');

      const dates = [
        '2027-07-19',
        '2027-07-20',
        '2027-07-21',
        '2027-07-22',
        '2027-07-23',
        '2027-09-20',
        '2027-09-21',
        '2027-09-22',
        '2027-09-23',
        '2027-09-24',
        '2027-12-14',
        '2027-12-15',
        '2027-12-16',
        '2027-12-17',
      ];

      const quartersOnJune19 = computeAnnualLeaveQuarters({
        targetYear: 2027,
        dates,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        todayKey: '2027-06-19',
        changeCount: 0,
      });

      expect(quartersOnJune19).toHaveLength(3);
      expect(quartersOnJune19[0].label).toBe('Quarter 1 – July');
      expect(quartersOnJune19[0].workingDays).toBe(5);
      expect(quartersOnJune19[0].reminderDate).toBe('2027-06-19');
      expect(quartersOnJune19[0].isReminderDue).toBe(true);
      expect(quartersOnJune19[0].status).toBe('ACTION_REQUIRED');
      expect(quartersOnJune19[0].canRequestChange).toBe(true);

      expect(quartersOnJune19[1].label).toBe('Quarter 2 – September');
      expect(quartersOnJune19[1].reminderDate).toBe('2027-08-20');
      expect(quartersOnJune19[1].isReminderDue).toBe(false);

      expect(quartersOnJune19[2].label).toBe('Quarter 3 – December');
      expect(quartersOnJune19[2].workingDays).toBe(4);
      expect(quartersOnJune19[2].reminderDate).toBe('2027-11-14');

      // Once 1 change is used, canRequestChange is false across ALL quarters
      const afterChangeUsed = computeAnnualLeaveQuarters({
        targetYear: 2027,
        dates,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        todayKey: '2027-08-20',
        changeCount: 1,
      });
      expect(afterChangeUsed[1].isReminderDue).toBe(true);
      expect(afterChangeUsed.every((q) => !q.canRequestChange)).toBe(true);

      // Partial LeaveRequest overlap on a quarter blocks canRequestChange for that quarter
      const partialConfirmed = computeAnnualLeaveQuarters({
        targetYear: 2027,
        dates,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        todayKey: '2027-06-19',
        confirmedAnnualDateSet: new Set(['2027-07-19', '2027-07-20']),
        changeCount: 0,
      });
      expect(partialConfirmed[0].canRequestChange).toBe(false);
      expect(partialConfirmed[0].status).toBe('ACTION_REQUIRED');
    });

    it('validates 1-time quarter change: disables previous months & HR non-leave periods, preserves other quarters', () => {
      const allApproved = [
        '2027-07-19',
        '2027-07-20',
        '2027-07-21',
        '2027-07-22',
        '2027-07-23',
        '2027-09-20',
        '2027-09-21',
        '2027-09-22',
        '2027-09-23',
        '2027-09-24',
        '2027-12-14',
        '2027-12-15',
        '2027-12-16',
        '2027-12-17',
      ];
      const q2Old = [
        '2027-09-20',
        '2027-09-21',
        '2027-09-22',
        '2027-09-23',
        '2027-09-24',
      ];

      // On August 20, selecting July (previous month) is blocked
      const pastMonth = validateQuarterChangeDates({
        targetYear: 2027,
        oldQuarterDates: q2Old,
        allApprovedDates: allApproved,
        newDates: ['2027-07-26', '2027-07-27'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        todayKey: '2027-08-20',
        minAllowedMonth: 8,
      });
      expect(pastMonth.ok).toBe(false);

      // Selecting HR blocked month (October) is blocked
      const hrBlocked = validateQuarterChangeDates({
        targetYear: 2027,
        oldQuarterDates: q2Old,
        allApprovedDates: allApproved,
        newDates: ['2027-10-11', '2027-10-12'],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        blockedMonths: [10],
        todayKey: '2027-08-20',
        minAllowedMonth: 8,
      });
      expect(hrBlocked.ok).toBe(false);

      // Valid shift to Nov 1-5 preserves Q1 & Q3 and replaces ONLY Q2
      const valid = validateQuarterChangeDates({
        targetYear: 2027,
        oldQuarterDates: q2Old,
        allApprovedDates: allApproved,
        newDates: [
          '2027-11-01',
          '2027-11-02',
          '2027-11-03',
          '2027-11-04',
          '2027-11-05',
        ],
        entitledDays: 14,
        staffType: StaffType.NON_ACADEMIC,
        schedules: [],
        blockedMonths: [10],
        todayKey: '2027-08-20',
        minAllowedMonth: 8,
      });
      expect(valid.ok).toBe(true);
      if (valid.ok) {
        expect(valid.combinedDates).toHaveLength(14);
        expect(valid.combinedDates).not.toContain('2027-09-20');
        expect(valid.combinedDates).toContain('2027-11-01');
        expect(valid.combinedDates).toContain('2027-07-19');
        expect(valid.combinedDates).toContain('2027-12-14');
      }
    });
  });

  describe('AnnualLeaveSubmissionService flows', () => {
    const createMocks = () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn(),
          findMany: jest.fn(),
        },
        annualLeaveWindow: {
          findUnique: jest.fn(),
          upsert: jest.fn(),
        },
        annualLeaveSubmission: {
          findUnique: jest.fn(),
          findMany: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
        },
        managedHoliday: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const notifications: any = {
        create: jest.fn().mockResolvedValue(undefined),
        createMany: jest.fn().mockResolvedValue(undefined),
        safeCreate: jest.fn().mockResolvedValue(undefined),
        safeCreateMany: jest.fn().mockResolvedValue(undefined),
      };
      const service = new AnnualLeaveSubmissionService(prisma, notifications);
      return { prisma, notifications, service };
    };

    it('HR opens submission window, sets deadline, and notifies all active employees', async () => {
      const { prisma, notifications, service } = createMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'hr-1',
        role: Role.HR,
        isSystemAdmin: true,
      });
      prisma.annualLeaveWindow.findUnique.mockResolvedValue(null);
      prisma.annualLeaveWindow.upsert.mockResolvedValue({
        id: 'win-2027',
        targetYear: 2027,
        deadline: new Date('2026-12-28T00:00:00.000Z'),
        isOpen: true,
        openedAt: new Date('2026-12-01T00:00:00.000Z'),
        openedBy: { id: 'hr-1', fullName: 'HR Admin' },
        _count: { submissions: 0 },
      });
      prisma.user.findMany.mockResolvedValue([
        { id: 'emp-1' },
        { id: 'emp-2' },
      ]);

      const result = await service.openOrUpdateWindow({
        actorUserId: 'hr-1',
        actorRole: Role.HR,
        targetYear: 2027,
        deadline: '2026-12-28',
        isOpen: true,
      });

      expect(result.notifiedCount).toBe(2);
      expect(result.window.deadline).toBe('2026-12-28');
      expect(notifications.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'emp-1',
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_OPENED,
          }),
          expect.objectContaining({
            userId: 'emp-2',
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_OPENED,
          }),
        ]),
      );
    });

    it('rejects non-HR attempting to open window', async () => {
      const { service } = createMocks();
      await expect(
        service.openOrUpdateWindow({
          actorUserId: 'emp-1',
          actorRole: Role.EMPLOYEE,
          targetYear: 2027,
          deadline: '2026-12-28',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks employee submitting >10 consecutive days or exceeding entitlement', async () => {
      const { prisma, service } = createMocks();
      // Joined in 2024 -> 14 days entitlement in 2027
      prisma.user.findUnique.mockResolvedValue({
        id: 'emp-1',
        fullName: 'Alice Perera',
        joinedAt: new Date('2024-01-10T00:00:00.000Z'),
        staffType: StaffType.NON_ACADEMIC,
        isSystemAdmin: false,
        workSchedules: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          isWorking: true,
        })),
      });
      prisma.annualLeaveWindow.findUnique.mockResolvedValue({
        id: 'win-2027',
        targetYear: 2027,
        deadline: new Date('2026-12-31T00:00:00.000Z'),
        isOpen: true,
      });
      prisma.annualLeaveSubmission.findUnique.mockResolvedValue(null);

      // > 10 consecutive days
      const elevenDays = Array.from({ length: 11 }, (_, i) => {
        const d = String(i + 1).padStart(2, '0');
        return `2027-06-${d}`;
      });
      await expect(
        service.submit({
          userId: 'emp-1',
          targetYear: 2027,
          dates: elevenDays,
        }),
      ).rejects.toThrow(BadRequestException);

      // > 14 entitlement (15 non-consecutive working days)
      const fifteenDays = [
        '2027-02-01',
        '2027-02-02',
        '2027-02-03',
        '2027-02-04',
        '2027-02-05',
        '2027-03-01',
        '2027-03-02',
        '2027-03-03',
        '2027-03-04',
        '2027-03-05',
        '2027-06-01',
        '2027-06-02',
        '2027-06-03',
        '2027-06-04',
        '2027-06-07',
      ];
      await expect(
        service.submit({
          userId: 'emp-1',
          targetYear: 2027,
          dates: fifteenDays,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('HR approves and rejects submissions and notifies employee', async () => {
      const { prisma, notifications, service } = createMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'hr-1',
        role: Role.HR,
        isSystemAdmin: true,
      });
      prisma.annualLeaveSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        windowId: 'win-2027',
        userId: 'emp-1',
        targetYear: 2027,
        totalDays: 5,
        status: AnnualLeaveSubmissionStatus.PENDING,
      });
      prisma.annualLeaveSubmission.update.mockResolvedValue({
        id: 'sub-1',
        windowId: 'win-2027',
        userId: 'emp-1',
        targetYear: 2027,
        dates: ['2027-04-05', '2027-04-06'],
        totalDays: 2,
        entitledDays: 14,
        status: AnnualLeaveSubmissionStatus.REJECTED,
        note: null,
        rejectionReason: 'Team overlap in April',
        reviewedAt: new Date(),
        reviewedBy: { id: 'hr-1', fullName: 'HR Admin' },
        submittedAt: new Date(),
        updatedAt: new Date(),
        user: {
          id: 'emp-1',
          fullName: 'Alice Perera',
          employeeId: 'EMP001',
          email: 'a@scot.lk',
          department: null,
        },
      });

      const rejected = await service.reject('sub-1', {
        actorUserId: 'hr-1',
        actorRole: Role.HR,
        rejectionReason: 'Team overlap in April',
      });
      expect(rejected.status).toBe(AnnualLeaveSubmissionStatus.REJECTED);
      expect(rejected.rejectionReason).toBe('Team overlap in April');
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'emp-1',
          type: NotificationType.ANNUAL_LEAVE_SUBMISSION_REJECTED,
        }),
      );

      // Approve flow
      prisma.annualLeaveSubmission.update.mockResolvedValue({
        id: 'sub-1',
        windowId: 'win-2027',
        userId: 'emp-1',
        targetYear: 2027,
        dates: ['2027-06-07', '2027-06-08'],
        totalDays: 2,
        entitledDays: 14,
        status: AnnualLeaveSubmissionStatus.APPROVED,
        note: null,
        rejectionReason: null,
        reviewedAt: new Date(),
        reviewedBy: { id: 'hr-1', fullName: 'HR Admin' },
        submittedAt: new Date(),
        updatedAt: new Date(),
        user: {
          id: 'emp-1',
          fullName: 'Alice Perera',
          employeeId: 'EMP001',
          email: 'a@scot.lk',
          department: null,
        },
      });

      const approved = await service.approve('sub-1', {
        actorUserId: 'hr-1',
        actorRole: Role.HR,
      });
      expect(approved.status).toBe(AnnualLeaveSubmissionStatus.APPROVED);
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'emp-1',
          type: NotificationType.ANNUAL_LEAVE_SUBMISSION_APPROVED,
        }),
      );
    });

    it('allows a rejected employee to resubmit and resets status to PENDING', async () => {
      const { prisma, notifications, service } = createMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'emp-1',
        fullName: 'Alice Perera',
        joinedAt: new Date('2024-01-10T00:00:00.000Z'),
        staffType: StaffType.NON_ACADEMIC,
        isSystemAdmin: false,
        workSchedules: [],
      });
      prisma.annualLeaveWindow.findUnique.mockResolvedValue({
        id: 'win-2027',
        targetYear: 2027,
        deadline: new Date('2026-12-31T00:00:00.000Z'),
        isOpen: true,
      });
      prisma.annualLeaveSubmission.findUnique.mockResolvedValue({
        id: 'sub-1',
        status: AnnualLeaveSubmissionStatus.REJECTED,
      });
      prisma.annualLeaveSubmission.update.mockResolvedValue({
        id: 'sub-1',
        windowId: 'win-2027',
        userId: 'emp-1',
        targetYear: 2027,
        dates: ['2027-06-07', '2027-06-08'],
        totalDays: 2,
        entitledDays: 14,
        status: AnnualLeaveSubmissionStatus.PENDING,
        note: 'Moved to June',
        rejectionReason: null,
        reviewedAt: null,
        reviewedBy: null,
        submittedAt: new Date(),
        updatedAt: new Date(),
        user: {
          id: 'emp-1',
          fullName: 'Alice Perera',
          employeeId: 'EMP001',
          email: 'a@scot.lk',
          department: null,
        },
      });
      prisma.user.findMany.mockResolvedValue([{ id: 'hr-1' }]);

      const resubmitted = await service.submit({
        userId: 'emp-1',
        targetYear: 2027,
        dates: ['2027-06-07', '2027-06-08'],
        note: 'Moved to June',
      });

      expect(resubmitted.status).toBe(AnnualLeaveSubmissionStatus.PENDING);
      expect(resubmitted.rejectionReason).toBeNull();
      expect(prisma.annualLeaveSubmission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sub-1' },
          data: expect.objectContaining({
            status: AnnualLeaveSubmissionStatus.PENDING,
            rejectionReason: null,
          }),
        }),
      );
      expect(notifications.safeCreateMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            userId: 'hr-1',
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_SUBMITTED,
          }),
        ]),
        expect.objectContaining({ skipEntityCheck: true }),
      );
    });

    it('returns department employees annual leave plans with HR status, quarters, and quarter changes for HOD', async () => {
      const { prisma, service } = createMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'hod-1',
        role: Role.HOD,
        isSystemAdmin: false,
        departmentId: 'dept-1',
      });
      prisma.user.findMany.mockResolvedValue([{ id: 'emp-1' }]);
      prisma.annualLeaveWindow.findUnique.mockResolvedValue({
        id: 'win-2027',
        targetYear: 2027,
        deadline: new Date('2026-12-14T00:00:00.000Z'),
        isOpen: false,
        blockedMonths: [8],
        blockedDates: [],
        openedAt: new Date('2026-12-01T00:00:00.000Z'),
        openedBy: { id: 'hr-1', fullName: 'HR Admin' },
        _count: { submissions: 1 },
      });
      prisma.annualLeaveSubmission.findMany.mockResolvedValue([
        {
          id: 'sub-1',
          windowId: 'win-2027',
          userId: 'emp-1',
          targetYear: 2027,
          dates: ['2027-11-01', '2027-11-02', '2027-11-03'],
          totalDays: 3,
          entitledDays: 14,
          status: AnnualLeaveSubmissionStatus.APPROVED,
          note: null,
          rejectionReason: null,
          changeCount: 1,
          pendingChangeQuarter: 1,
          pendingChangeOldDates: ['2027-07-19', '2027-07-20', '2027-07-21'],
          pendingChangeNewDates: ['2027-11-01', '2027-11-02', '2027-11-03'],
          pendingChangeNote: 'Shifted to November',
          pendingChangeStatus: AnnualLeaveSubmissionStatus.APPROVED,
          pendingChangeRejectNote: null,
          pendingChangeRequestedAt: new Date('2027-06-19T00:00:00.000Z'),
          pendingChangeReviewedAt: new Date('2027-06-20T00:00:00.000Z'),
          reviewedAt: new Date('2027-06-20T00:00:00.000Z'),
          reviewedBy: { id: 'hr-1', fullName: 'HR Admin' },
          submittedAt: new Date('2026-12-05T00:00:00.000Z'),
          updatedAt: new Date('2027-06-20T00:00:00.000Z'),
          user: {
            id: 'emp-1',
            fullName: 'Disitha Ranasinghe',
            employeeId: 'EMP001',
            email: 'disitha@scot.lk',
            joinedAt: new Date('2024-01-10T00:00:00.000Z'),
            staffType: StaffType.NON_ACADEMIC,
            workSchedules: [],
            department: { id: 'dept-1', name: 'IT', code: 'IT' },
          },
        },
      ]);

      const result = await service.listForSupervisor('hod-1', 2027);
      expect(result.teamCount).toBe(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].status).toBe(AnnualLeaveSubmissionStatus.APPROVED);
      expect(result.items[0].changeCount).toBe(1);
      expect(result.items[0].pendingChange?.status).toBe(
        AnnualLeaveSubmissionStatus.APPROVED,
      );
      expect(result.items[0].pendingChange?.oldDates).toEqual([
        '2027-07-19',
        '2027-07-20',
        '2027-07-21',
      ]);
      expect(result.items[0].quarters).toHaveLength(1);
      expect(result.items[0].quarters[0].label).toBe('Quarter 1 – November');
    });
  });

  describe('Route precedence (AnnualLeaveSubmissionController before LeaveRequestsController)', () => {
    it('routes GET /leaves/annual-submissions to AnnualLeaveSubmissionController instead of LeaveRequestsController :id', async () => {
      const listForHr = jest.fn().mockResolvedValue({
        targetYear: 2027,
        defaultDeadline: '2026-12-14',
        window: null,
        items: [],
      });
      const findOne = jest.fn();

      const moduleRef = await Test.createTestingModule({
        controllers: [AnnualLeaveSubmissionController, LeaveRequestsController],
        providers: [
          { provide: AnnualLeaveSubmissionService, useValue: { listForHr } },
          { provide: LeaveRequestsService, useValue: { findOne } },
          { provide: PrismaService, useValue: {} },
        ],
      }).compile();

      const app = moduleRef.createNestApplication();
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      );
      await app.listen(0);
      try {
        const url = await app.getUrl();
        const res = await fetch(
          `${url}/leaves/annual-submissions?actorUserId=hr-1&targetYear=2027`,
        );
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.targetYear).toBe(2027);
        expect(listForHr).toHaveBeenCalledWith('hr-1', 2027, undefined);
        expect(findOne).not.toHaveBeenCalled();
      } finally {
        await app.close();
      }
    });
  });
});
