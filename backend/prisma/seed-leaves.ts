import {
  LeaveStatus,
  LeaveType,
  PrismaClient,
  ShortLeaveDuration,
  StaffType,
} from '@prisma/client';
import { utcDateOnly } from '../src/hr/holidays';
import {
  billedHoursForRequest,
  hoursToDays,
  round4,
} from '../src/leave/leave-rules';

function d(year: number, month: number, day: number) {
  return utcDateOnly(year, month - 1, day);
}

export async function seedLeaveRequests(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
): Promise<{ requestCount: number; compOffCount: number }> {
  const userIds = Object.values(userIdByEmail);
  await prisma.leaveRequest.deleteMany({
    where: { userId: { in: userIds } },
  });

  const compOffRows = await prisma.leaveBalance.findMany({
    where: { leaveType: LeaveType.COMP_OFF, userId: { in: userIds } },
  });

  for (const row of compOffRows) {
    await prisma.compOffBalance.upsert({
      where: { userId_year: { userId: row.userId, year: row.year } },
      create: {
        userId: row.userId,
        year: row.year,
        earnedDays: row.entitled,
        usedDays: row.used,
      },
      update: {
        earnedDays: row.entitled,
        usedDays: row.used,
      },
    });
  }

  const kasunId = userIdByEmail['kasun.rathnayake@scot.lk'];
  if (kasunId) {
    // Attendance seed typically exhausts casual. Free two days so sample
    // casual / short-leave requests stay within remaining balance.
    const kasunCasual = await prisma.leaveBalance.findUnique({
      where: {
        userId_year_leaveType: {
          userId: kasunId,
          year: 2026,
          leaveType: LeaveType.CASUAL,
        },
      },
    });
    if (kasunCasual) {
      await prisma.leaveBalance.update({
        where: { id: kasunCasual.id },
        data: { used: Math.max(0, kasunCasual.used - 2) },
      });
    }

    const extra = 2;
    const current = await prisma.compOffBalance.findUnique({
      where: { userId_year: { userId: kasunId, year: 2026 } },
    });
    const earnedDays = round4((current?.earnedDays ?? 0) + extra);
    await prisma.compOffBalance.upsert({
      where: { userId_year: { userId: kasunId, year: 2026 } },
      create: {
        userId: kasunId,
        year: 2026,
        earnedDays,
        usedDays: current?.usedDays ?? 0,
        notes: 'Manual lieu credit for off-day workshop coverage',
      },
      update: {
        earnedDays,
        notes: 'Manual lieu credit for off-day workshop coverage',
      },
    });
    await prisma.leaveBalance.upsert({
      where: {
        userId_year_leaveType: {
          userId: kasunId,
          year: 2026,
          leaveType: LeaveType.COMP_OFF,
        },
      },
      create: {
        userId: kasunId,
        year: 2026,
        leaveType: LeaveType.COMP_OFF,
        entitled: earnedDays,
        used: current?.usedDays ?? 0,
      },
      update: { entitled: earnedDays },
    });
  }

  const staff = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      email: true,
      staffType: true,
      workSchedules: { select: { dayOfWeek: true, isWorking: true } },
    },
  });
  const staffByEmail = Object.fromEntries(staff.map((row) => [row.email, row]));

  const hrId = userIdByEmail['hr@scot.lk'];
  const hodId = userIdByEmail['hod.test@scot.lk'];

  type SeedLeave = {
    email: string;
    type: LeaveType;
    startDate: Date;
    endDate: Date;
    shortLeaveDuration?: ShortLeaveDuration;
    isHalfDay?: boolean;
    reason: string;
    status: LeaveStatus;
    rejectionReason?: string;
    hodApprovedAt?: Date;
    hodApprovedById?: string;
    hrApprovedAt?: Date;
    hrApprovedById?: string;
    balanceDeducted?: boolean;
  };

  const samples: SeedLeave[] = [
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.CASUAL,
      startDate: d(2026, 11, 5),
      endDate: d(2026, 11, 5),
      reason: 'Family matter in Kandy — need one day of casual leave.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.SHORT_LEAVE,
      startDate: d(2026, 11, 6),
      endDate: d(2026, 11, 6),
      shortLeaveDuration: ShortLeaveDuration.HOUR_1,
      reason: 'Bank appointment after the morning lecture.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.ANNUAL,
      startDate: d(2026, 12, 7),
      endDate: d(2026, 12, 11),
      reason: 'Planned year-end travel. Applied more than 30 days in advance.',
      status: LeaveStatus.PENDING_HR,
      hodApprovedAt: new Date('2026-10-20T09:00:00.000Z'),
      hodApprovedById: hodId,
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.CASUAL,
      startDate: d(2026, 9, 14),
      endDate: d(2026, 9, 14),
      reason: 'Personal errand — cancelled before approval.',
      status: LeaveStatus.CANCELLED,
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.ANNUAL,
      startDate: d(2026, 8, 3),
      endDate: d(2026, 8, 7),
      reason: 'August holiday request — rejected (coverage clash).',
      status: LeaveStatus.REJECTED,
      rejectionReason: 'Department workshop scheduled the same week.',
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.SHORT_LEAVE,
      startDate: d(2026, 10, 16),
      endDate: d(2026, 10, 16),
      shortLeaveDuration: ShortLeaveDuration.MIN_30,
      reason: 'Short clinic visit, already taken.',
      status: LeaveStatus.APPROVED,
      hodApprovedAt: new Date('2026-10-15T08:30:00.000Z'),
      hodApprovedById: hodId,
      hrApprovedAt: new Date('2026-10-15T11:00:00.000Z'),
      hrApprovedById: hrId,
      balanceDeducted: true,
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      type: LeaveType.COMP_OFF,
      startDate: d(2026, 11, 13),
      endDate: d(2026, 11, 13),
      reason: 'Taking lieu leave earned from weekend workshop coverage.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
    {
      email: 'tharushi.gunasekara@scot.lk',
      type: LeaveType.MATERNITY,
      startDate: d(2026, 12, 1),
      endDate: d(2027, 2, 28),
      reason: 'Maternity leave for expected live birth.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
    {
      email: 'hod.test@scot.lk',
      type: LeaveType.PATERNITY,
      startDate: d(2026, 12, 17),
      endDate: d(2026, 12, 21),
      reason: 'Paternity leave following the birth of a child.',
      status: LeaveStatus.PENDING_HR,
    },
    {
      email: 'hasitha.perera@scot.lk',
      type: LeaveType.HALF_DAY,
      startDate: d(2026, 11, 4),
      endDate: d(2026, 11, 4),
      isHalfDay: true,
      reason: 'Half-day leave for a visa appointment.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
    {
      email: 'sanduni.wijesinghe@scot.lk',
      type: LeaveType.CASUAL,
      startDate: d(2026, 11, 9),
      endDate: d(2026, 11, 9),
      reason: 'Casual leave for a family ceremony.',
      status: LeaveStatus.PENDING_SUPERVISOR,
    },
  ];

  let created = 0;
  for (const sample of samples) {
    const user = staffByEmail[sample.email];
    const userId = userIdByEmail[sample.email];
    if (!user || !userId) continue;

    const isHalfDay = sample.isHalfDay ?? sample.type === LeaveType.HALF_DAY;
    const durationHours = billedHoursForRequest({
      type: sample.type,
      startDate: sample.startDate,
      endDate: sample.endDate,
      isHalfDay,
      shortLeaveDuration: sample.shortLeaveDuration,
      staffType: user.staffType as StaffType,
      schedules: user.workSchedules,
    });

    await prisma.leaveRequest.create({
      data: {
        userId,
        type: sample.type,
        startDate: sample.startDate,
        endDate: sample.endDate,
        durationHours,
        shortLeaveDuration: sample.shortLeaveDuration,
        isHalfDay,
        reason: sample.reason,
        status: sample.status,
        rejectionReason: sample.rejectionReason,
        hodApprovedAt: sample.hodApprovedAt,
        hodApprovedById: sample.hodApprovedById,
        hrApprovedAt: sample.hrApprovedAt,
        hrApprovedById: sample.hrApprovedById,
        balanceDeducted: sample.balanceDeducted ?? false,
      },
    });
    created += 1;

    if (sample.balanceDeducted && sample.type === LeaveType.SHORT_LEAVE) {
      const days = hoursToDays(durationHours);
      await prisma.leaveBalance.updateMany({
        where: {
          userId,
          year: sample.startDate.getUTCFullYear(),
          leaveType: LeaveType.CASUAL,
        },
        data: { used: { increment: days } },
      });
    }
  }

  const compOffCount = await prisma.compOffBalance.count();
  return { requestCount: created, compOffCount };
}
