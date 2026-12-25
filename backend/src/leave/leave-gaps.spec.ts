import { BadRequestException } from '@nestjs/common';
import {
  EmploymentStatus,
  Gender,
  HalfDayPeriod,
  LeaveType,
  MaritalStatus,
  Role,
  ShortLeaveDuration,
  StaffType,
} from '@prisma/client';
import { casualEntitlement } from '../hr/leave-entitlement';
import { LeaveService } from './leave.service';
import { LeaveRequestsService } from './leave-requests.service';
import {
  billedHoursByYear,
  billedHoursForRequest,
  parseDateOnly,
} from './leave-rules';

const monFriSchedules = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
  dayOfWeek,
  isWorking: dayOfWeek <= 5,
}));

describe('Leave system gap fixes', () => {
  it('accrues 0.5/month from join month during probation, resets & grants 7 days after probation, and handles extended probation', async () => {
    const joinedAt = new Date('2026-03-15T00:00:00.000Z');
    const probationEndDate = new Date('2026-09-15T00:00:00.000Z');
    const probation = { status: EmploymentStatus.PROBATION, probationEndDate };

    // Join month (March) -> 0.5 days immediately
    expect(
      casualEntitlement(
        joinedAt,
        2026,
        new Date('2026-03-15T00:00:00.000Z'),
        probation,
      ),
    ).toBe(0.5);
    // Month 2 (April) -> 1.0 day
    expect(
      casualEntitlement(
        joinedAt,
        2026,
        new Date('2026-04-01T00:00:00.000Z'),
        probation,
      ),
    ).toBe(1.0);
    // Month 6 (August) -> 3.0 days
    expect(
      casualEntitlement(
        joinedAt,
        2026,
        new Date('2026-08-10T00:00:00.000Z'),
        probation,
      ),
    ).toBe(3.0);

    // Extended probation (pushed to Dec 15) -> continues 0.5/month in October (8 months = 4.0 days)
    expect(
      casualEntitlement(joinedAt, 2026, new Date('2026-10-05T00:00:00.000Z'), {
        status: EmploymentStatus.PROBATION,
        probationEndDate: new Date('2026-12-15T00:00:00.000Z'),
      }),
    ).toBe(4.0);

    // After probation ends (Sep 15) -> full 7 days (not pro-rated)
    expect(
      casualEntitlement(
        joinedAt,
        2026,
        new Date('2026-09-15T00:00:00.000Z'),
        probation,
      ),
    ).toBe(7);

    // Verify ensureBalancesFor resets unused probation casual leave (used -> 0, entitled -> 7)
    // and promotes user status from PROBATION to PERMANENT.
    const updateManyBalance = jest.fn().mockResolvedValue({ count: 1 });
    const updateManyUser = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      leaveBalance: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        updateMany: updateManyBalance,
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          gender: Gender.MALE,
          maritalStatus: MaritalStatus.SINGLE,
          status: EmploymentStatus.PROBATION,
          probationEndDate,
        }),
        updateMany: updateManyUser,
      },
    };

    const service = new LeaveService(prisma as never);
    await service.ensureBalances(
      'u1',
      joinedAt,
      2026,
      new Date('2026-09-16T00:00:00.000Z'),
      {
        gender: Gender.MALE,
        maritalStatus: MaritalStatus.SINGLE,
        status: EmploymentStatus.PROBATION,
        probationEndDate,
      },
    );

    expect(updateManyBalance).toHaveBeenCalledWith({
      where: {
        userId: { in: ['u1'] },
        year: 2026,
        leaveType: LeaveType.CASUAL,
        entitled: { lt: 7 },
      },
      data: { entitled: 7, used: 0 },
    });
    expect(updateManyUser).toHaveBeenCalledWith({
      where: {
        id: { in: ['u1'] },
        status: EmploymentStatus.PROBATION,
      },
      data: { status: EmploymentStatus.PERMANENT },
    });
  });

  it('rejects short leave and half day on non-working days (Sunday or HR holiday)', () => {
    const sunday = parseDateOnly('2026-12-27'); // Sunday
    const tuesday = parseDateOnly('2026-12-29'); // Tuesday

    // Short leave on Sunday -> 0 billed hours
    expect(
      billedHoursForRequest({
        type: LeaveType.CASUAL,
        startDate: sunday,
        endDate: sunday,
        isHalfDay: false,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        staffType: StaffType.NON_ACADEMIC,
        schedules: monFriSchedules,
      }),
    ).toBe(0);

    // Half day on Sunday -> 0 billed hours
    expect(
      billedHoursForRequest({
        type: LeaveType.CASUAL,
        startDate: sunday,
        endDate: sunday,
        isHalfDay: true,
        shortLeaveDuration: null,
        staffType: StaffType.NON_ACADEMIC,
        schedules: monFriSchedules,
      }),
    ).toBe(0);

    // Short leave on an HR-managed holiday -> 0 billed hours
    expect(
      billedHoursForRequest({
        type: LeaveType.CASUAL,
        startDate: tuesday,
        endDate: tuesday,
        isHalfDay: false,
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        staffType: StaffType.NON_ACADEMIC,
        schedules: monFriSchedules,
        managedHolidayKeys: new Set(['2026-12-29']),
      }),
    ).toBe(0);
  });

  it('skips HR-managed holidays during multi-day leave billing', () => {
    // Mon 2026-12-28 .. Wed 2026-12-30 (3 working days), with Tue 2026-12-29 as HR holiday -> 2 days (18h)
    const startDate = parseDateOnly('2026-12-28');
    const endDate = parseDateOnly('2026-12-30');
    const managedHolidayKeys = new Set(['2026-12-29']);

    const hours = billedHoursForRequest({
      type: LeaveType.CASUAL,
      startDate,
      endDate,
      isHalfDay: false,
      shortLeaveDuration: null,
      staffType: StaffType.NON_ACADEMIC,
      schedules: monFriSchedules,
      managedHolidayKeys,
    });
    expect(hours).toBe(18);

    const byYear = billedHoursByYear({
      type: LeaveType.CASUAL,
      startDate,
      endDate,
      isHalfDay: false,
      shortLeaveDuration: null,
      staffType: StaffType.NON_ACADEMIC,
      schedules: monFriSchedules,
      managedHolidayKeys,
    });
    expect(byYear.get(2026)).toBe(18);
  });

  it('rejects half-day Annual leave and Sunday short leave via LeaveRequestsService.create', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          role: Role.EMPLOYEE,
          gender: Gender.MALE,
          maritalStatus: MaritalStatus.SINGLE,
          staffType: StaffType.NON_ACADEMIC,
          joinedAt: new Date('2024-01-01T00:00:00.000Z'),
          workSchedules: monFriSchedules,
          shift: { startTime: '08:00', endTime: '17:00' },
        }),
      },
      managedHoliday: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const service = new LeaveRequestsService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );

    // Half-day Annual leave via API -> rejected
    await expect(
      service.create({
        userId: 'u1',
        type: LeaveType.ANNUAL,
        startDate: '2027-02-15',
        endDate: '2027-02-15',
        isHalfDay: true,
        halfDayPeriod: HalfDayPeriod.MORNING,
        startTime: '08:00',
        endTime: '12:30',
        reason: 'Personal errand',
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'Half-day leave is only allowed for casual leave',
      ),
    );

    // Short leave on a Sunday via API -> rejected
    await expect(
      service.create({
        userId: 'u1',
        type: LeaveType.CASUAL,
        startDate: '2026-12-27', // Sunday
        endDate: '2026-12-27',
        shortLeaveDuration: ShortLeaveDuration.HOUR_1,
        startTime: '09:00',
        endTime: '10:00',
        reason: 'Sunday test',
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'The selected dates do not include any working days',
      ),
    );
  });
});
