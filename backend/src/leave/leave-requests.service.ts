import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Gender,
  LeaveStatus,
  LeaveType,
  MaritalStatus,
  NotificationType,
  Prisma,
  Role,
  ShortLeaveDuration,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddCompOffDto } from './dto/add-comp-off.dto';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { LeaveService } from './leave.service';
import {
  ACTIVE_LEAVE_STATUSES,
  ADVANCE_NOTICE_DAYS,
  ANNUAL_MAX_APPLICATIONS_PER_YEAR,
  MAX_CONSECUTIVE_CALENDAR_DAYS,
  MAX_SHORT_LEAVE_HOURS_PER_DAY,
  SHORT_LEAVE_HOURS,
  addUtcDays,
  balanceBucket,
  billedHoursByYear,
  billedHoursForRequest,
  calendarDaysInclusive,
  datesOverlap,
  hoursToDays,
  occupiesFullDay,
  parseDateOnly,
  round4,
  todayInColombo,
} from './leave-rules';

const ADMIN_ROLES = new Set<Role>([Role.HR, Role.ADMIN_LOGISTICS, Role.DI]);

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  ANNUAL: 'Annual leave',
  CASUAL: 'Casual leave',
  SHORT_LEAVE: 'Short leave',
  HALF_DAY: 'Half day',
  MATERNITY: 'Maternity',
  PATERNITY: 'Paternity',
  BEREAVEMENT: 'Bereavement',
  NO_PAY: 'No-pay',
  COMP_OFF: 'Comp-off / Lieu',
};

const requestInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      email: true,
      gender: true,
      maritalStatus: true,
      staffType: true,
      role: true,
      supervisorId: true,
      department: { select: { id: true, name: true, code: true } },
      _count: { select: { subordinates: true } },
    },
  },
  hodApprovedBy: {
    select: { id: true, fullName: true, employeeId: true },
  },
  hrApprovedBy: {
    select: { id: true, fullName: true, employeeId: true },
  },
} satisfies Prisma.LeaveRequestInclude;

type LeaveRequestWithUser = Prisma.LeaveRequestGetPayload<{
  include: typeof requestInclude;
}>;

type Applicant = Prisma.UserGetPayload<{
  select: {
    id: true;
    role: true;
    gender: true;
    maritalStatus: true;
    staffType: true;
    joinedAt: true;
    workSchedules: { select: { dayOfWeek: true; isWorking: true } };
  };
}>;

type TxClient = Prisma.TransactionClient;

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leaveBalances: LeaveService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateLeaveRequestDto) {
    const applicant = await this.loadApplicant(dto.userId);
    const parsed = this.parseCreateInput(dto, applicant);

    await this.assertCreateRules(applicant, parsed);
    const skipHod = await this.applicantSkipsHod(applicant.id, applicant.role);

    const created = await this.prisma.leaveRequest.create({
      data: {
        userId: applicant.id,
        type: parsed.type,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        durationHours: parsed.durationHours,
        shortLeaveDuration: parsed.shortLeaveDuration,
        isHalfDay: parsed.isHalfDay,
        reason: parsed.reason,
        attachmentUrl: parsed.attachmentUrl,
        status: skipHod ? LeaveStatus.PENDING_HR : LeaveStatus.PENDING_HOD,
      },
      include: requestInclude,
    });

    await this.notifyApproversOnSubmit(created);

    return this.toResponse(created);
  }

  async findMine(userId: string, year?: number) {
    await this.loadApplicant(userId);
    await this.promoteHodSelfLeaves();

    const where: Prisma.LeaveRequestWhereInput = { userId };
    if (year) {
      const start = parseDateOnly(`${year}-01-01`);
      const end = parseDateOnly(`${year}-12-31`);
      where.AND = [{ startDate: { lte: end } }, { endDate: { gte: start } }];
    }

    const rows = await this.prisma.leaveRequest.findMany({
      where,
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }],
    });

    return rows.map((row) => this.toResponse(row));
  }

  async findOne(id: string, userId: string) {
    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: requestInclude,
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (row.userId !== userId) {
      throw new ForbiddenException('You can only view your own leave requests');
    }
    return this.toResponse(row);
  }

  async cancel(id: string, userId: string) {
    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (row.userId !== userId) {
      throw new ForbiddenException('You can only cancel your own leave requests');
    }
    if (
      row.status !== LeaveStatus.PENDING_HOD &&
      row.status !== LeaveStatus.PENDING_HR
    ) {
      throw new BadRequestException('Only pending leave requests can be cancelled');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (row.balanceDeducted) {
        const applicant = await this.loadApplicant(row.userId, tx);
        await this.reverseDeduction(tx, row, applicant);
      }

      return tx.leaveRequest.update({
        where: { id },
        data: {
          status: LeaveStatus.CANCELLED,
          balanceDeducted: false,
        },
        include: requestInclude,
      });
    });

    return this.toResponse(updated);
  }

  async getMyBalances(userId: string, year = todayInColombo().getUTCFullYear()) {
    const snapshot = await this.leaveBalances.getBalances(userId, year);
    const pendingByType = await this.pendingDaysByType(userId, year);

    const balances = snapshot.balances.map((row) => {
      const pending = pendingByType.get(row.leaveType) ?? 0;
      const remaining = round4(row.entitled - row.used - pending);
      return {
        ...row,
        pending,
        remaining,
      };
    });

    const compOff = await this.leaveBalances.ensureCompOffBalance(userId, year);
    const pendingCompOff = pendingByType.get(LeaveType.COMP_OFF) ?? 0;

    return {
      ...snapshot,
      balances,
      compOff: {
        id: compOff.id,
        userId,
        year,
        earnedDays: compOff.earnedDays,
        usedDays: compOff.usedDays,
        pendingDays: pendingCompOff,
        remaining: round4(compOff.earnedDays - compOff.usedDays - pendingCompOff),
        notes: compOff.notes,
      },
    };
  }

  async addCompOff(dto: AddCompOffDto) {
    if (!ADMIN_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only HR, Admin & Logistics, and DI can add compensatory off',
      );
    }

    const applicant = await this.loadApplicant(dto.userId);
    const year = dto.year ?? todayInColombo().getUTCFullYear();
    const days = round4(dto.days);

    await this.leaveBalances.ensureBalances(dto.userId, applicant.joinedAt, year);
    const current = await this.leaveBalances.ensureCompOffBalance(dto.userId, year);
    const earnedDays = round4(current.earnedDays + days);

    const [compOff] = await this.prisma.$transaction([
      this.prisma.compOffBalance.update({
        where: { id: current.id },
        data: {
          earnedDays,
          notes: dto.notes?.trim() || current.notes,
        },
      }),
      this.prisma.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId: dto.userId,
            year,
            leaveType: LeaveType.COMP_OFF,
          },
        },
        data: { entitled: earnedDays },
      }),
    ]);

    return {
      ...compOff,
      remaining: round4(compOff.earnedDays - compOff.usedDays),
    };
  }

  async findPendingForHod(hodUserId: string) {
    await this.loadActor(hodUserId);
    await this.promoteHodSelfLeaves();

    const [subordinateCount, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { supervisorId: hodUserId } }),
      this.prisma.leaveRequest.findMany({
        where: {
          status: LeaveStatus.PENDING_HOD,
          userId: { not: hodUserId },
          user: { supervisorId: hodUserId },
        },
        include: requestInclude,
        orderBy: [{ createdAt: 'asc' }],
      }),
    ]);

    return {
      subordinateCount,
      items: rows.map((row) => this.toResponse(row)),
    };
  }

  async findPendingForHr(
    actorUserId: string,
    filters?: { departmentId?: string; type?: LeaveType },
  ) {
    const actor = await this.loadActor(actorUserId);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can view the HR leave queue');
    }
    await this.promoteHodSelfLeaves();

    const rows = await this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveStatus.PENDING_HR,
        ...(filters?.type ? { type: filters.type } : {}),
        ...(filters?.departmentId
          ? { user: { departmentId: filters.departmentId } }
          : {}),
      },
      include: requestInclude,
      orderBy: [{ createdAt: 'asc' }],
    });

    return {
      items: rows.map((row) => this.toResponse(row)),
    };
  }

  async approveByHod(id: string, actorUserId: string) {
    const row = await this.requirePendingForHod(id, actorUserId);

    const updated = await this.prisma.leaveRequest.update({
      where: { id: row.id },
      data: {
        status: LeaveStatus.PENDING_HR,
        hodApprovedAt: new Date(),
        hodApprovedById: actorUserId,
      },
      include: requestInclude,
    });

    const actor = await this.loadActor(actorUserId);
    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_HOD_APPROVED,
      'Leave approved by HOD',
      `${actor.fullName} approved your ${LEAVE_TYPE_LABELS[updated.type]} (${formatLeaveSpan(updated.startDate, updated.endDate)}). It is now with HR.`,
      updated.id,
    );

    await this.notifyHrPendingAfterHod(updated, actor.fullName);

    return this.toResponse(updated);
  }

  async rejectByHod(id: string, actorUserId: string, reason: string) {
    const row = await this.requirePendingForHod(id, actorUserId);
    const rejectionReason = reason.trim();
    const updated = await this.rejectPending(row.id, row, rejectionReason);
    const actor = await this.loadActor(actorUserId);

    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_REJECTED,
      'Leave declined by HOD',
      `${actor.fullName} declined your ${LEAVE_TYPE_LABELS[updated.type]} (${formatLeaveSpan(updated.startDate, updated.endDate)}): ${rejectionReason}`,
      updated.id,
    );

    return this.toResponse(updated);
  }

  async approveByHr(id: string, hrUserId: string) {
    const hr = await this.requireHrActor(hrUserId);

    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (row.status === LeaveStatus.APPROVED) {
      throw new BadRequestException('This leave request is already approved');
    }
    if (row.status !== LeaveStatus.PENDING_HR) {
      throw new BadRequestException('Leave must be pending HR approval');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const applicant = await this.loadApplicant(row.userId, tx);
      if (!row.balanceDeducted) {
        await this.deductBalances(tx, row, applicant);
      }
      return tx.leaveRequest.update({
        where: { id },
        data: {
          status: LeaveStatus.APPROVED,
          hrApprovedAt: new Date(),
          hrApprovedById: hrUserId,
          balanceDeducted: true,
        },
        include: requestInclude,
      });
    });

    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_HR_APPROVED,
      'Leave approved',
      `${hr.fullName} approved your ${LEAVE_TYPE_LABELS[updated.type]} (${formatLeaveSpan(updated.startDate, updated.endDate)}). Remember to set Google Calendar to Out of Office.`,
      updated.id,
    );

    return this.toResponse(updated);
  }

  async rejectByHr(id: string, actorUserId: string, reason: string) {
    const hr = await this.requireHrActor(actorUserId);
    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (row.status !== LeaveStatus.PENDING_HR) {
      throw new BadRequestException('Leave must be pending HR approval');
    }

    const rejectionReason = reason.trim();
    const updated = await this.rejectPending(row.id, row, rejectionReason);

    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_REJECTED,
      'Leave declined by HR',
      `${hr.fullName} declined your ${LEAVE_TYPE_LABELS[updated.type]} (${formatLeaveSpan(updated.startDate, updated.endDate)}): ${rejectionReason}`,
      updated.id,
    );

    return this.toResponse(updated);
  }

  private parseCreateInput(dto: CreateLeaveRequestDto, applicant: Applicant) {
    let startDate: Date;
    let endDate: Date;
    try {
      startDate = parseDateOnly(dto.startDate, 'startDate');
      endDate = parseDateOnly(dto.endDate ?? dto.startDate, 'endDate');
    } catch {
      throw new BadRequestException('startDate and endDate must be valid ISO dates');
    }

    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('endDate cannot be before startDate');
    }

    const type = dto.type;
    const isHalfDay = type === LeaveType.HALF_DAY ? true : Boolean(dto.isHalfDay);
    const shortLeaveDuration =
      type === LeaveType.SHORT_LEAVE ? dto.shortLeaveDuration : null;

    if (type === LeaveType.SHORT_LEAVE) {
      if (!shortLeaveDuration) {
        throw new BadRequestException(
          'Short leave must be 30 minutes, 1 hour, or 1.5 hours',
        );
      }
      if (!Object.prototype.hasOwnProperty.call(SHORT_LEAVE_HOURS, shortLeaveDuration)) {
        throw new BadRequestException(
          'Short leave must be 30 minutes, 1 hour, or 1.5 hours',
        );
      }
      if (!isSameRange(startDate, endDate)) {
        throw new BadRequestException('Short leave must be on a single day');
      }
      if (isHalfDay) {
        throw new BadRequestException('Short leave cannot be marked as half day');
      }
    }

    if (isHalfDay && !isSameRange(startDate, endDate)) {
      throw new BadRequestException('Half-day leave must be on a single day');
    }

    const durationHours = billedHoursForRequest({
      type,
      startDate,
      endDate,
      isHalfDay,
      shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
    });

    if (durationHours <= 0) {
      throw new BadRequestException(
        'The selected dates do not include any working days',
      );
    }

    return {
      type,
      startDate,
      endDate,
      isHalfDay,
      shortLeaveDuration: shortLeaveDuration ?? null,
      durationHours: round4(durationHours),
      hoursByYear: billedHoursByYear({
        type,
        startDate,
        endDate,
        isHalfDay,
        shortLeaveDuration,
        staffType: applicant.staffType,
        schedules: applicant.workSchedules,
      }),
      reason: dto.reason.trim(),
      attachmentUrl: dto.attachmentUrl?.trim() || null,
    };
  }

  private async assertCreateRules(
    applicant: Applicant,
    parsed: ReturnType<LeaveRequestsService['parseCreateInput']>,
  ) {
    const today = todayInColombo();
    const consecutive = calendarDaysInclusive(parsed.startDate, parsed.endDate);

    if (
      parsed.type !== LeaveType.MATERNITY &&
      consecutive > MAX_CONSECUTIVE_CALENDAR_DAYS
    ) {
      throw new BadRequestException(
        `Leave cannot exceed ${MAX_CONSECUTIVE_CALENDAR_DAYS} consecutive days`,
      );
    }

    if (parsed.type === LeaveType.ANNUAL || parsed.type === LeaveType.PATERNITY) {
      const minStart = addUtcDays(today, ADVANCE_NOTICE_DAYS);
      if (parsed.startDate.getTime() < minStart.getTime()) {
        throw new BadRequestException(
          'Annual and paternity leave must be applied at least 30 days in advance',
        );
      }
    }

    if (parsed.type === LeaveType.ANNUAL) {
      const year = parsed.startDate.getUTCFullYear();
      const yearStart = parseDateOnly(`${year}-01-01`);
      const yearEnd = parseDateOnly(`${year}-12-31`);
      const existing = await this.prisma.leaveRequest.count({
        where: {
          userId: applicant.id,
          type: LeaveType.ANNUAL,
          status: { in: [...ACTIVE_LEAVE_STATUSES] },
          startDate: { gte: yearStart, lte: yearEnd },
        },
      });
      if (existing >= ANNUAL_MAX_APPLICATIONS_PER_YEAR) {
        throw new BadRequestException(
          'Annual leave can be applied a maximum of 3 times per year',
        );
      }
    }

    if (parsed.type === LeaveType.MATERNITY) {
      if (applicant.gender !== Gender.FEMALE || applicant.maritalStatus !== MaritalStatus.MARRIED) {
        throw new BadRequestException(
          'Maternity leave is only available to married female staff',
        );
      }
    }

    if (parsed.type === LeaveType.PATERNITY) {
      if (applicant.gender !== Gender.MALE || applicant.maritalStatus !== MaritalStatus.MARRIED) {
        throw new BadRequestException(
          'Paternity leave is only available to married male staff',
        );
      }
    }

    await this.assertNoOverlap(applicant.id, parsed);

    for (const [year, hours] of parsed.hoursByYear) {
      await this.leaveBalances.ensureBalances(applicant.id, applicant.joinedAt, year);
      const pending = await this.pendingDaysByType(applicant.id, year);

      const bucket = balanceBucket(parsed.type);
      const neededDays = hoursToDays(hours);

      if (parsed.type === LeaveType.NO_PAY) {
        const casualRemaining = await this.remainingDays(
          applicant.id,
          year,
          LeaveType.CASUAL,
          pending.get(LeaveType.CASUAL) ?? 0,
        );
        if (casualRemaining > 0) {
          throw new BadRequestException(
            'No-pay leave is only allowed after casual leave is exhausted',
          );
        }
        continue;
      }

      if (bucket === LeaveType.COMP_OFF) {
        const remaining = await this.remainingCompOff(
          applicant.id,
          year,
          pending.get(LeaveType.COMP_OFF) ?? 0,
        );
        if (remaining + 1e-6 < neededDays) {
          throw new BadRequestException(
            `Insufficient compensatory off balance (${remaining} days remaining)`,
          );
        }
        continue;
      }

      const remaining = await this.remainingDays(
        applicant.id,
        year,
        bucket,
        pending.get(bucket) ?? 0,
      );
      if (remaining + 1e-6 < neededDays) {
        throw new BadRequestException(
          `Insufficient ${bucket.toLowerCase().replace(/_/g, ' ')} balance (${remaining} days remaining)`,
        );
      }
    }
  }

  private async assertNoOverlap(
    userId: string,
    parsed: ReturnType<LeaveRequestsService['parseCreateInput']>,
  ) {
    const overlapping = await this.prisma.leaveRequest.findMany({
      where: {
        userId,
        status: { in: [...ACTIVE_LEAVE_STATUSES] },
        startDate: { lte: parsed.endDate },
        endDate: { gte: parsed.startDate },
      },
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        durationHours: true,
        isHalfDay: true,
        status: true,
      },
    });

    const conflicts = overlapping.filter((row) =>
      datesOverlap(parsed.startDate, parsed.endDate, row.startDate, row.endDate),
    );
    if (conflicts.length === 0) {
      return;
    }

    if (parsed.type === LeaveType.SHORT_LEAVE) {
      const blocking = conflicts.filter((row) => occupiesFullDay(row.type, row.isHalfDay));
      if (blocking.length > 0) {
        throw new BadRequestException(
          'Short leave cannot overlap an existing full-day or half-day leave',
        );
      }
      const shortHours = conflicts
        .filter((row) => row.type === LeaveType.SHORT_LEAVE)
        .reduce((sum, row) => sum + row.durationHours, 0);
      if (shortHours + parsed.durationHours > MAX_SHORT_LEAVE_HOURS_PER_DAY + 1e-6) {
        throw new BadRequestException(
          'Short leave on the same day cannot exceed 1.5 hours in total',
        );
      }
      return;
    }

    throw new BadRequestException(
      'You already have an approved or pending leave request on these dates',
    );
  }

  private async remainingDays(
    userId: string,
    year: number,
    leaveType: LeaveType,
    pendingDays: number,
  ) {
    const row = await this.prisma.leaveBalance.findUnique({
      where: {
        userId_year_leaveType: { userId, year, leaveType },
      },
    });
    if (!row) {
      return 0;
    }
    return round4(row.entitled - row.used - pendingDays);
  }

  private async remainingCompOff(userId: string, year: number, pendingDays: number) {
    const row = await this.leaveBalances.ensureCompOffBalance(userId, year);
    return round4(row.earnedDays - row.usedDays - pendingDays);
  }

  private async pendingDaysByType(userId: string, year: number) {
    const yearStart = parseDateOnly(`${year}-01-01`);
    const yearEnd = parseDateOnly(`${year}-12-31`);
    const rows = await this.prisma.leaveRequest.findMany({
      where: {
        userId,
        status: { in: [LeaveStatus.PENDING_HOD, LeaveStatus.PENDING_HR] },
        startDate: { lte: yearEnd },
        endDate: { gte: yearStart },
      },
      select: {
        type: true,
        durationHours: true,
        startDate: true,
        endDate: true,
        isHalfDay: true,
        shortLeaveDuration: true,
      },
    });

    const applicant = await this.loadApplicant(userId);
    const pending = new Map<LeaveType, number>();
    for (const row of rows) {
      const hoursByYear = billedHoursByYear({
        type: row.type,
        startDate: row.startDate,
        endDate: row.endDate,
        isHalfDay: row.isHalfDay,
        shortLeaveDuration: row.shortLeaveDuration,
        staffType: applicant.staffType,
        schedules: applicant.workSchedules,
      });
      const hours = hoursByYear.get(year) ?? 0;
      if (hours <= 0) continue;
      const bucket = balanceBucket(row.type);
      pending.set(bucket, round4((pending.get(bucket) ?? 0) + hoursToDays(hours)));
    }
    return pending;
  }

  private async deductBalances(
    tx: TxClient,
    row: {
      userId: string;
      type: LeaveType;
      startDate: Date;
      endDate: Date;
      isHalfDay: boolean;
      shortLeaveDuration: ShortLeaveDuration | null;
    },
    applicant: Applicant,
  ) {
    const hoursByYear = billedHoursByYear({
      type: row.type,
      startDate: row.startDate,
      endDate: row.endDate,
      isHalfDay: row.isHalfDay,
      shortLeaveDuration: row.shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
    });
    const bucket = balanceBucket(row.type);

    for (const [year, hours] of hoursByYear) {
      const days = hoursToDays(hours);
      if (days <= 0) continue;
      await this.leaveBalances.ensureBalances(row.userId, applicant.joinedAt, year);

      await tx.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId: row.userId,
            year,
            leaveType: bucket,
          },
        },
        data: { used: { increment: days } },
      });

      if (bucket === LeaveType.COMP_OFF) {
        const current = await this.leaveBalances.ensureCompOffBalance(row.userId, year);
        await tx.compOffBalance.update({
          where: { id: current.id },
          data: { usedDays: { increment: days } },
        });
      }
    }
  }

  private async reverseDeduction(
    tx: TxClient,
    row: {
      userId: string;
      type: LeaveType;
      startDate: Date;
      endDate: Date;
      isHalfDay: boolean;
      shortLeaveDuration: ShortLeaveDuration | null;
    },
    applicant: Applicant,
  ) {
    const hoursByYear = billedHoursByYear({
      type: row.type,
      startDate: row.startDate,
      endDate: row.endDate,
      isHalfDay: row.isHalfDay,
      shortLeaveDuration: row.shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
    });
    const bucket = balanceBucket(row.type);

    for (const [year, hours] of hoursByYear) {
      const days = hoursToDays(hours);
      if (days <= 0) continue;

      await tx.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId: row.userId,
            year,
            leaveType: bucket,
          },
        },
        data: { used: { decrement: days } },
      });

      if (bucket === LeaveType.COMP_OFF) {
        const current = await this.leaveBalances.ensureCompOffBalance(row.userId, year);
        await tx.compOffBalance.update({
          where: { id: current.id },
          data: { usedDays: { decrement: days } },
        });
      }
    }
  }

  private async requirePendingForHod(id: string, actorUserId: string) {
    await this.loadActor(actorUserId);
    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { user: { select: { id: true, supervisorId: true } } },
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (row.userId === actorUserId) {
      throw new ForbiddenException('You cannot approve your own leave');
    }
    if (row.user.supervisorId !== actorUserId) {
      throw new ForbiddenException('You can only act on leave from your direct reports');
    }
    if (row.status !== LeaveStatus.PENDING_HOD) {
      throw new BadRequestException('This leave is not waiting for HOD approval');
    }
    return row;
  }

  private async requireHrActor(actorUserId: string) {
    const actor = await this.loadActor(actorUserId);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can give final leave approval');
    }
    return actor;
  }

  private async loadActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  private async rejectPending(
    id: string,
    row: {
      userId: string;
      type: LeaveType;
      startDate: Date;
      endDate: Date;
      isHalfDay: boolean;
      shortLeaveDuration: ShortLeaveDuration | null;
      balanceDeducted: boolean;
    },
    rejectionReason: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (row.balanceDeducted) {
        const applicant = await this.loadApplicant(row.userId, tx);
        await this.reverseDeduction(tx, row, applicant);
      }
      return tx.leaveRequest.update({
        where: { id },
        data: {
          status: LeaveStatus.REJECTED,
          rejectionReason,
          balanceDeducted: false,
        },
        include: requestInclude,
      });
    });
  }

  private async notifyLeave(
    userId: string,
    type: NotificationType,
    title: string,
    message: string,
    leaveRequestId: string,
  ) {
    await this.notifications.create({
      userId,
      type,
      title,
      message,
      leaveRequestId,
    });
  }

  private async notifyApproversOnSubmit(row: LeaveRequestWithUser) {
    const applicantName = row.user.fullName;
    const leaveLabel = LEAVE_TYPE_LABELS[row.type];
    const span = formatLeaveSpan(row.startDate, row.endDate);
    const title = 'New leave request';
    const message = `${applicantName} has applied for ${leaveLabel} (${span}).`;

    if (row.status === LeaveStatus.PENDING_HR) {
      await this.notifyActiveHrUsers(
        row.userId,
        NotificationType.LEAVE_SUBMITTED,
        title,
        message,
        row.id,
      );
      return;
    }

    const supervisorId = row.user.supervisorId;
    if (!supervisorId || supervisorId === row.userId) return;

    await this.notifyLeave(
      supervisorId,
      NotificationType.LEAVE_SUBMITTED,
      title,
      message,
      row.id,
    );
  }

  private async notifyHrPendingAfterHod(
    row: LeaveRequestWithUser,
    hodName: string,
  ) {
    const leaveLabel = LEAVE_TYPE_LABELS[row.type];
    const span = formatLeaveSpan(row.startDate, row.endDate);
    await this.notifyActiveHrUsers(
      row.userId,
      NotificationType.LEAVE_PENDING_HR,
      'Leave pending HR approval',
      `${row.user.fullName}'s ${leaveLabel} (${span}) has been approved by ${hodName} and is pending HR approval.`,
      row.id,
    );
  }

  private async notifyActiveHrUsers(
    excludeUserId: string,
    type: NotificationType,
    title: string,
    message: string,
    leaveRequestId: string,
  ) {
    const hrs = await this.prisma.user.findMany({
      where: {
        role: Role.HR,
        status: { notIn: ['RESIGNED', 'TERMINATED'] },
        id: { not: excludeUserId },
      },
      select: { id: true },
    });
    for (const hr of hrs) {
      await this.notifyLeave(hr.id, type, title, message, leaveRequestId);
    }
  }

  private async loadApplicant(userId: string, tx?: TxClient): Promise<Applicant> {
    const client = tx ?? this.prisma;
    const user = await client.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        gender: true,
        maritalStatus: true,
        staffType: true,
        joinedAt: true,
        workSchedules: {
          select: { dayOfWeek: true, isWorking: true },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  private async applicantSkipsHod(userId: string, role: Role) {
    if (role === Role.HOD) return true;
    const reports = await this.prisma.user.count({ where: { supervisorId: userId } });
    return reports > 0;
  }

  private async promoteHodSelfLeaves() {
    await this.prisma.leaveRequest.updateMany({
      where: {
        status: LeaveStatus.PENDING_HOD,
        OR: [
          { user: { role: Role.HOD } },
          { user: { subordinates: { some: {} } } },
        ],
      },
      data: { status: LeaveStatus.PENDING_HR },
    });
  }

  private toResponse(row: LeaveRequestWithUser) {
    const { user, ...rest } = row;
    const { _count, ...publicUser } = user;
    return {
      ...rest,
      user: publicUser,
      billedDays: hoursToDays(row.durationHours),
      skipsHodApproval: user.role === Role.HOD || (_count?.subordinates ?? 0) > 0,
    };
  }
}

function isSameRange(start: Date, end: Date) {
  return start.getTime() === end.getTime();
}

function formatLeaveSpan(start: Date, end: Date) {
  const from = start.toISOString().slice(0, 10);
  const to = end.toISOString().slice(0, 10);
  return from === to ? from : `${from} → ${to}`;
}
