import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnualLeaveSubmissionStatus,
  EmploymentStatus,
  Gender,
  HalfDayPeriod,
  LeaveStatus,
  LeaveType,
  ManagedHolidayType,
  MaritalStatus,
  NotificationType,
  Prisma,
  Role,
  ShortLeaveDuration,
  StaffType,
} from '@prisma/client';
import {
  findActiveDepartmentHodId,
  reportsToDepartmentHod,
} from '../common/department-hod';
import {
  INACTIVE_EMPLOYMENT_STATUSES,
  activeResignationLastDays,
} from '../common/exit-cleanup';
import { holidayAudiencesForStaffType } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { assertTicketAttachment } from '../files/file-policy';
import { NotificationsGateway } from '../notifications/notifications.gateway';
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
  addHoursToHhMm,
  addUtcDays,
  assertHalfDayTimes,
  assertShortLeaveTimes,
  balanceBucket,
  billedHoursByYear,
  billedHoursForRequest,
  calendarDaysInclusive,
  datesOverlap,
  eachUtcDate,
  halfDayTimeWindow,
  hoursToDays,
  isShortDurationLeave,
  isWorkingDate,
  occupiesFullDay,
  parseDateOnly,
  round4,
  todayInColombo,
  utcDateKey,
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
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
    },
  },
  hrApprovedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
    },
  },
} satisfies Prisma.LeaveRequestInclude;

type LeaveRequestWithUser = Prisma.LeaveRequestGetPayload<{
  include: typeof requestInclude;
}>;

type Applicant = Prisma.UserGetPayload<{
  select: {
    id: true;
    role: true;
    status: true;
    isSystemAdmin: true;
    gender: true;
    maritalStatus: true;
    staffType: true;
    joinedAt: true;
    workSchedules: { select: { dayOfWeek: true; isWorking: true } };
    shift: { select: { startTime: true; endTime: true } };
  };
}>;

type TxClient = Prisma.TransactionClient;

@Injectable()
export class LeaveRequestsService {
  private readonly logger = new Logger(LeaveRequestsService.name);
  private legacyLeaveMigrated = false;
  private legacyMigrationPromise: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly leaveBalances: LeaveService,
    private readonly notifications: NotificationsService,
    private readonly realtime: NotificationsGateway,
  ) {}

  async create(dto: CreateLeaveRequestDto) {
    if (dto.attachmentUrl?.trim()) {
      const settings = await this.prisma.systemSettings.findUnique({
        where: { id: 'default' },
        select: { maxPhotoSizeMB: true, maxDocumentSizeMB: true },
      });
      await assertTicketAttachment({
        dataUrl: dto.attachmentUrl,
        maxSizeMB: Math.max(
          settings?.maxPhotoSizeMB ?? 2,
          settings?.maxDocumentSizeMB ?? 5,
        ),
      });
    }
    const applicant = await this.loadApplicant(dto.userId);
    if (
      applicant.isSystemAdmin === true ||
      (applicant.status &&
        INACTIVE_EMPLOYMENT_STATUSES.includes(applicant.status))
    ) {
      throw new ForbiddenException(
        'Inactive or system accounts cannot apply for leave',
      );
    }
    const managedHolidayKeys = await this.loadManagedHolidayKeysForRange(
      dto.startDate,
      dto.endDate ?? dto.startDate,
      applicant.staffType,
    );
    const parsed = this.parseCreateInput(dto, applicant, managedHolidayKeys);

    const lastDays = await activeResignationLastDays(this.prisma, [
      applicant.id,
    ]);
    const lastDay = lastDays.get(applicant.id);
    if (lastDay && utcDateKey(parsed.endDate) > lastDay) {
      throw new BadRequestException(
        `Leave cannot extend past your last working day (${lastDay}).`,
      );
    }

    // Heal missing/inactive employee → supervisor link so the queue + notify work.
    await this.ensureApplicantSupervisorLink(applicant.id);

    // Pre-provision yearly leave balance rows outside the transaction so we never
    // acquire a second pool connection while holding the FOR UPDATE user lock.
    for (const year of parsed.hoursByYear.keys()) {
      await this.leaveBalances.ensureBalances(
        applicant.id,
        applicant.joinedAt,
        year,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "users" WHERE id = ${applicant.id} FOR UPDATE`;
      }
      await this.assertCreateRules(applicant, parsed, tx);
      return tx.leaveRequest.create({
        data: {
          userId: applicant.id,
          type: parsed.type,
          startDate: parsed.startDate,
          endDate: parsed.endDate,
          durationHours: parsed.durationHours,
          shortLeaveDuration: parsed.shortLeaveDuration,
          isHalfDay: parsed.isHalfDay,
          halfDayPeriod: parsed.halfDayPeriod,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          reason: parsed.reason,
          attachmentUrl: parsed.attachmentUrl,
          status: LeaveStatus.PENDING_SUPERVISOR,
        },
        include: requestInclude,
      });
    });

    await this.notifyApproversOnSubmit(created);
    this.publishLeave('leave.created', created);

    return this.toResponse(created);
  }

  async findMine(userId: string, year?: number) {
    await this.loadApplicant(userId);
    await this.migrateLegacyPendingStatuses();

    const where: Prisma.LeaveRequestWhereInput = { userId };
    if (year) {
      const start = parseDateOnly(`${year}-01-01`);
      const end = parseDateOnly(`${year}-12-31`);
      where.AND = [{ startDate: { lte: end } }, { endDate: { gte: start } }];
    }

    return this.listWithoutAttachments({
      where,
      orderBy: [{ createdAt: 'desc' }],
    });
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
      throw new ForbiddenException(
        'You can only cancel your own leave requests',
      );
    }
    if (
      row.status !== LeaveStatus.PENDING_SUPERVISOR &&
      row.status !== LeaveStatus.PENDING_HOD &&
      row.status !== LeaveStatus.PENDING_HR
    ) {
      throw new BadRequestException(
        'Only pending leave requests can be cancelled',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "leave_requests" WHERE id = ${id} FOR UPDATE`;
      }
      const locked = await tx.leaveRequest.findUnique({ where: { id } });
      if (!locked) {
        throw new NotFoundException(`Leave request ${id} not found`);
      }
      if (locked.userId !== userId) {
        throw new ForbiddenException(
          'You can only cancel your own leave requests',
        );
      }
      if (
        locked.status !== LeaveStatus.PENDING_SUPERVISOR &&
        locked.status !== LeaveStatus.PENDING_HOD &&
        locked.status !== LeaveStatus.PENDING_HR
      ) {
        throw new BadRequestException(
          'Only pending leave requests can be cancelled',
        );
      }

      if (locked.balanceDeducted) {
        const applicant = await this.loadApplicant(locked.userId, tx);
        await this.reverseDeduction(tx, locked, applicant);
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

    this.publishLeave('leave.cancelled', updated);
    await this.notifyApproversOnCancel(updated);
    return this.toResponse(updated);
  }

  async getMyBalances(
    userId: string,
    year = todayInColombo().getUTCFullYear(),
  ) {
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
        remaining: round4(
          compOff.earnedDays - compOff.usedDays - pendingCompOff,
        ),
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

    await this.leaveBalances.ensureBalances(
      dto.userId,
      applicant.joinedAt,
      year,
    );
    const current = await this.leaveBalances.ensureCompOffBalance(
      dto.userId,
      year,
    );

    const compOff = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "comp_off_balances" WHERE id = ${current.id} FOR UPDATE`;
      }
      const updatedCompOff = await tx.compOffBalance.update({
        where: { id: current.id },
        data: {
          earnedDays: { increment: days },
          ...(dto.notes?.trim() ? { notes: dto.notes.trim() } : {}),
        },
      });
      await tx.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId: dto.userId,
            year,
            leaveType: LeaveType.COMP_OFF,
          },
        },
        data: { entitled: round4(updatedCompOff.earnedDays) },
      });
      return updatedCompOff;
    });

    await this.notifications.safeCreate(
      {
        userId: dto.userId,
        type: NotificationType.COMP_OFF_GRANTED,
        title: 'Compensatory off granted',
        message: `You have been granted ${days} compensatory off day${days === 1 ? '' : 's'} for ${year}${dto.notes?.trim() ? ` (${dto.notes.trim()})` : ''}.`,
      },
      { skipEntityCheck: true, context: 'leave.addCompOff' },
    );

    return {
      ...compOff,
      remaining: round4(compOff.earnedDays - compOff.usedDays),
    };
  }

  async findPendingForHod(hodUserId: string) {
    const actor = await this.loadActor(hodUserId);
    await this.migrateLegacyPendingStatuses();

    const reportFilter: Prisma.UserWhereInput =
      actor.role === Role.COO
        ? {
            OR: [
              { supervisorId: hodUserId },
              { supervisorId: null },
              {
                supervisor: {
                  status: { in: [...INACTIVE_EMPLOYMENT_STATUSES] },
                },
              },
            ],
          }
        : { supervisorId: hodUserId };

    const [subordinateCount, rows] = await Promise.all([
      this.prisma.user.count({ where: reportFilter }),
      this.listWithoutAttachments({
        where: {
          status: {
            in: [LeaveStatus.PENDING_SUPERVISOR, LeaveStatus.PENDING_HOD],
          },
          userId: { not: hodUserId },
          user: reportFilter,
        },
        orderBy: [{ createdAt: 'asc' }],
      }),
    ]);

    return {
      subordinateCount,
      items: rows,
    };
  }

  /** HR read-only leave register (all statuses). */
  async findPendingForHr(
    actorUserId: string,
    filters?: { departmentId?: string; type?: LeaveType },
  ) {
    const actor = await this.loadActor(actorUserId);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can view the leave register');
    }
    await this.migrateLegacyPendingStatuses();

    const items = await this.listWithoutAttachments({
      where: {
        ...(filters?.type ? { type: filters.type } : {}),
        ...(filters?.departmentId
          ? { user: { departmentId: filters.departmentId } }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return { items };
  }

  async approveByHod(id: string, actorUserId: string) {
    const row = await this.requirePendingForSupervisor(id, actorUserId);
    const actor = await this.loadActor(actorUserId);

    // Pre-provision balance rows outside the transaction so deductBalances never
    // acquires a second pool connection while holding the FOR UPDATE lock.
    const preApplicant = await this.loadApplicant(row.userId);
    const startYear = row.startDate.getUTCFullYear();
    const endYear = row.endDate.getUTCFullYear();
    for (let y = startYear; y <= endYear; y += 1) {
      await this.leaveBalances.ensureBalances(
        row.userId,
        preApplicant.joinedAt,
        y,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "leave_requests" WHERE id = ${row.id} FOR UPDATE`;
      }
      const locked = await tx.leaveRequest.findUnique({
        where: { id: row.id },
      });
      if (
        !locked ||
        (locked.status !== LeaveStatus.PENDING_SUPERVISOR &&
          locked.status !== LeaveStatus.PENDING_HOD)
      ) {
        throw new BadRequestException(
          'This leave request has already been processed',
        );
      }
      const applicant = await this.loadApplicant(locked.userId, tx);
      if (!locked.balanceDeducted) {
        await this.deductBalances(tx, locked, applicant);
      }
      return tx.leaveRequest.update({
        where: { id: locked.id },
        data: {
          status: LeaveStatus.APPROVED,
          hodApprovedAt: new Date(),
          hodApprovedById: actorUserId,
          balanceDeducted: true,
        },
        include: requestInclude,
      });
    });

    const leaveLabel = LEAVE_TYPE_LABELS[updated.type];
    const span = formatLeaveSpan(updated.startDate, updated.endDate);
    const applicantName = formatPersonName(updated.user);

    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_HOD_APPROVED,
      'Leave approved',
      `${formatPersonName(actor)} approved your ${leaveLabel} (${span}). Remember to set Google Calendar to Out of Office.`,
      updated.id,
    );

    await this.notifyActiveHrUsers(
      updated.userId,
      NotificationType.LEAVE_HOD_APPROVED,
      'Leave approved by supervisor',
      `${applicantName}'s ${leaveLabel} (${span}) was approved by ${formatPersonName(actor)}.`,
      updated.id,
    );

    this.publishLeave('leave.approved', updated);
    return this.toResponse(updated);
  }

  async rejectByHod(id: string, actorUserId: string, reason: string) {
    const row = await this.requirePendingForSupervisor(id, actorUserId);
    const rejectionReason = reason.trim();
    const updated = await this.rejectPending(
      row.id,
      row,
      rejectionReason,
      actorUserId,
    );
    const actor = await this.loadActor(actorUserId);
    const leaveLabel = LEAVE_TYPE_LABELS[updated.type];
    const span = formatLeaveSpan(updated.startDate, updated.endDate);
    const applicantName = formatPersonName(updated.user);

    await this.notifyLeave(
      updated.userId,
      NotificationType.LEAVE_REJECTED,
      'Leave declined by supervisor',
      `${formatPersonName(actor)} declined your ${leaveLabel} (${span}): ${rejectionReason}`,
      updated.id,
    );

    await this.notifyActiveHrUsers(
      updated.userId,
      NotificationType.LEAVE_REJECTED,
      'Leave declined by supervisor',
      `${applicantName}'s ${leaveLabel} (${span}) was declined by ${formatPersonName(actor)}: ${rejectionReason}`,
      updated.id,
    );

    this.publishLeave('leave.rejected', updated);
    return this.toResponse(updated);
  }

  async approveByHr(_id: string, _hrUserId: string) {
    throw new ForbiddenException(
      'Leave approval is HOD-only. HR can view leave requests but cannot approve them.',
    );
  }

  async rejectByHr(_id: string, _actorUserId: string, _reason: string) {
    throw new ForbiddenException(
      'Leave rejection is HOD-only. HR can view leave requests but cannot reject them.',
    );
  }

  private async loadManagedHolidayKeys(
    start: Date,
    end: Date,
    client: PrismaService | TxClient = this.prisma,
    staffType?: StaffType | null,
  ): Promise<Set<string>> {
    const rows = await client.managedHoliday.findMany({
      where: {
        date: { gte: start, lte: end },
        type: { not: ManagedHolidayType.EVENT },
        ...(staffType
          ? { audience: { in: holidayAudiencesForStaffType(staffType) } }
          : {}),
      },
      select: { date: true },
    });
    return new Set(rows.map((row) => utcDateKey(row.date)));
  }

  private async loadManagedHolidayKeysForRange(
    startIso: string,
    endIso: string,
    staffType?: StaffType | null,
  ): Promise<Set<string>> {
    try {
      const start = parseDateOnly(startIso, 'startDate');
      const end = parseDateOnly(endIso, 'endDate');
      if (end.getTime() < start.getTime()) return new Set();
      return await this.loadManagedHolidayKeys(
        start,
        end,
        this.prisma,
        staffType,
      );
    } catch {
      return new Set();
    }
  }

  private parseCreateInput(
    dto: CreateLeaveRequestDto,
    applicant: Applicant,
    managedHolidayKeys?: ReadonlySet<string>,
  ) {
    let startDate: Date;
    let endDate: Date;
    try {
      startDate = parseDateOnly(dto.startDate, 'startDate');
      endDate = parseDateOnly(dto.endDate ?? dto.startDate, 'endDate');
    } catch {
      throw new BadRequestException(
        'startDate and endDate must be valid ISO dates',
      );
    }

    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('endDate cannot be before startDate');
    }

    const type = dto.type;
    if (
      Boolean(dto.isHalfDay) &&
      type !== LeaveType.CASUAL &&
      type !== LeaveType.HALF_DAY
    ) {
      throw new BadRequestException(
        'Half-day leave is only allowed for casual leave',
      );
    }
    if (
      dto.shortLeaveDuration &&
      type !== LeaveType.CASUAL &&
      type !== LeaveType.SHORT_LEAVE
    ) {
      throw new BadRequestException(
        'Short leave is only allowed for casual leave',
      );
    }
    const isHalfDay =
      type === LeaveType.HALF_DAY ? true : Boolean(dto.isHalfDay);
    const shortLeaveDuration =
      type === LeaveType.SHORT_LEAVE ||
      (type === LeaveType.CASUAL && dto.shortLeaveDuration)
        ? (dto.shortLeaveDuration ?? null)
        : null;
    const halfDayPeriod: HalfDayPeriod | null =
      isHalfDay || type === LeaveType.HALF_DAY
        ? (dto.halfDayPeriod ?? null)
        : null;

    if (shortLeaveDuration && isHalfDay) {
      throw new BadRequestException('Short leave cannot be marked as half day');
    }

    if (shortLeaveDuration) {
      if (
        !Object.prototype.hasOwnProperty.call(
          SHORT_LEAVE_HOURS,
          shortLeaveDuration,
        )
      ) {
        throw new BadRequestException(
          'Short leave must be 30 minutes, 1 hour, or 1.5 hours',
        );
      }
      if (!isSameRange(startDate, endDate)) {
        throw new BadRequestException('Short leave must be on a single day');
      }
    }

    if (isHalfDay && !isSameRange(startDate, endDate)) {
      throw new BadRequestException('Half-day leave must be on a single day');
    }

    if (isHalfDay && !halfDayPeriod) {
      throw new BadRequestException('Half day must be Morning or Afternoon');
    }

    let startTime: string | null = null;
    let endTime: string | null = null;
    const shift = applicant.shift;

    if (isShortDurationLeave(type, shortLeaveDuration, isHalfDay)) {
      const hours = SHORT_LEAVE_HOURS[shortLeaveDuration!];
      if (!dto.startTime?.trim()) {
        throw new BadRequestException('Start time is required for short leave');
      }
      startTime = dto.startTime.trim();
      endTime = dto.endTime?.trim() || addHoursToHhMm(startTime, hours);
      if (!endTime) {
        throw new BadRequestException('Could not calculate end time');
      }
      const timeError = assertShortLeaveTimes({
        startTime,
        endTime,
        durationHours: hours,
        shift,
      });
      if (timeError) throw new BadRequestException(timeError);
    } else if (isHalfDay && halfDayPeriod) {
      const slot = halfDayTimeWindow(halfDayPeriod, shift);
      startTime = dto.startTime?.trim() || slot.startTime;
      endTime = dto.endTime?.trim() || slot.endTime;
      const timeError = assertHalfDayTimes({
        period: halfDayPeriod,
        startTime,
        endTime,
        shift,
      });
      if (timeError) throw new BadRequestException(timeError);
    }

    const durationHours = billedHoursForRequest({
      type,
      startDate,
      endDate,
      isHalfDay,
      shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
      managedHolidayKeys,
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
      halfDayPeriod,
      startTime,
      endTime,
      durationHours: round4(durationHours),
      hoursByYear: billedHoursByYear({
        type,
        startDate,
        endDate,
        isHalfDay,
        shortLeaveDuration,
        staffType: applicant.staffType,
        schedules: applicant.workSchedules,
        managedHolidayKeys,
      }),
      managedHolidayKeys,
      reason: dto.reason.trim(),
      attachmentUrl: dto.attachmentUrl?.trim() || null,
    };
  }

  private async assertCreateRules(
    applicant: Applicant,
    parsed: ReturnType<LeaveRequestsService['parseCreateInput']>,
    db: TxClient | PrismaService = this.prisma,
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

    if (parsed.type === LeaveType.ANNUAL) {
      const requestedYears = [...parsed.hoursByYear.keys()];
      const requestedWorkingKeys = eachUtcDate(parsed.startDate, parsed.endDate)
        .filter((d) =>
          isWorkingDate(
            d,
            applicant.staffType,
            applicant.workSchedules,
            parsed.managedHolidayKeys,
          ),
        )
        .map((d) => utcDateKey(d));

      const [approvedPlans, annualWindows] = await Promise.all([
        typeof db.annualLeaveSubmission?.findMany === 'function'
          ? db.annualLeaveSubmission.findMany({
              where: {
                userId: applicant.id,
                targetYear: { in: requestedYears },
                status: AnnualLeaveSubmissionStatus.APPROVED,
              },
              select: {
                targetYear: true,
                dates: true,
                pendingChangeStatus: true,
                pendingChangeOldDates: true,
              },
            })
          : Promise.resolve([]),
        typeof db.annualLeaveWindow?.findMany === 'function'
          ? db.annualLeaveWindow.findMany({
              where: { targetYear: { in: requestedYears } },
              select: {
                targetYear: true,
                blockedMonths: true,
                blockedDates: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const approvedPlanDateSet = new Set<string>();
      const pendingReplacementOldSet = new Set<string>();
      for (const plan of approvedPlans) {
        for (const d of plan.dates ?? []) approvedPlanDateSet.add(d);
        if (plan.pendingChangeStatus === AnnualLeaveSubmissionStatus.PENDING) {
          for (const d of plan.pendingChangeOldDates ?? []) {
            pendingReplacementOldSet.add(d);
          }
        }
      }

      if (requestedWorkingKeys.some((k) => pendingReplacementOldSet.has(k))) {
        throw new BadRequestException(
          'These annual leave dates currently have a 1-time change request pending HR review',
        );
      }

      const coveredByApprovedPlan =
        requestedWorkingKeys.length > 0 &&
        requestedWorkingKeys.every((k) => approvedPlanDateSet.has(k));

      if (!coveredByApprovedPlan) {
        // Enforce HR non-leave periods for ad-hoc annual leave requests
        const windowByYear = new Map(
          annualWindows.map((w) => [w.targetYear, w]),
        );
        for (const key of requestedWorkingKeys) {
          const y = Number(key.slice(0, 4));
          const m = Number(key.slice(5, 7));
          const win = windowByYear.get(y);
          if (!win) continue;
          if ((win.blockedMonths ?? []).includes(m)) {
            throw new BadRequestException(
              `${key} falls within an HR non-leave period and cannot be selected for annual leave`,
            );
          }
          if ((win.blockedDates ?? []).includes(key)) {
            throw new BadRequestException(
              `${key} is marked by HR as a non-leave date and cannot be selected for annual leave`,
            );
          }
        }

        const minStart = addUtcDays(today, ADVANCE_NOTICE_DAYS);
        if (parsed.startDate.getTime() < minStart.getTime()) {
          throw new BadRequestException(
            'Annual and paternity leave must be applied at least 30 days in advance',
          );
        }

        const year = parsed.startDate.getUTCFullYear();
        const yearStart = parseDateOnly(`${year}-01-01`);
        const yearEnd = parseDateOnly(`${year}-12-31`);
        const existing = await db.leaveRequest.count({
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
      } else if (parsed.startDate.getTime() < today.getTime()) {
        throw new BadRequestException(
          'Cannot apply for annual leave dates that have already passed',
        );
      }
    } else if (parsed.type === LeaveType.PATERNITY) {
      const minStart = addUtcDays(today, ADVANCE_NOTICE_DAYS);
      if (parsed.startDate.getTime() < minStart.getTime()) {
        throw new BadRequestException(
          'Annual and paternity leave must be applied at least 30 days in advance',
        );
      }
    }

    if (parsed.type === LeaveType.MATERNITY) {
      if (
        applicant.gender !== Gender.FEMALE ||
        applicant.maritalStatus !== MaritalStatus.MARRIED
      ) {
        throw new BadRequestException(
          'Maternity leave is only available to married female staff',
        );
      }
    }

    if (parsed.type === LeaveType.PATERNITY) {
      if (
        applicant.gender !== Gender.MALE ||
        applicant.maritalStatus !== MaritalStatus.MARRIED
      ) {
        throw new BadRequestException(
          'Paternity leave is only available to married male staff',
        );
      }
    }

    await this.assertNoOverlap(applicant.id, parsed, db);

    for (const [year, hours] of parsed.hoursByYear) {
      const pending = await this.pendingDaysByType(
        applicant.id,
        year,
        applicant,
        db,
      );

      const bucket = balanceBucket(parsed.type);
      const neededDays = hoursToDays(hours);

      if (parsed.type === LeaveType.NO_PAY) {
        const casualRemaining = await this.remainingDays(
          applicant.id,
          year,
          LeaveType.CASUAL,
          pending.get(LeaveType.CASUAL) ?? 0,
          db,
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
          db,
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
        db,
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
    db: TxClient | PrismaService = this.prisma,
  ) {
    const overlapping = await db.leaveRequest.findMany({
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
        shortLeaveDuration: true,
        status: true,
      },
    });

    // Also block non-Annual leave applications that overlap approved pre-planned annual leave dates.
    if (
      parsed.type !== LeaveType.ANNUAL &&
      typeof db.annualLeaveSubmission?.findMany === 'function'
    ) {
      const requestedKeys = eachUtcDate(parsed.startDate, parsed.endDate).map(
        (d) => d.toISOString().slice(0, 10),
      );
      const requestedKeySet = new Set(requestedKeys);
      const years = [
        ...new Set(
          requestedKeys.map((key) => Number.parseInt(key.slice(0, 4), 10)),
        ),
      ].filter((year) => Number.isFinite(year));
      if (years.length > 0) {
        const approvedPlans = await db.annualLeaveSubmission.findMany({
          where: {
            userId,
            status: AnnualLeaveSubmissionStatus.APPROVED,
            targetYear: { in: years },
          },
          select: { dates: true },
        });
        const conflictDate = approvedPlans
          .flatMap((plan) => plan.dates)
          .find((dateKey) => requestedKeySet.has(dateKey));
        if (conflictDate) {
          throw new BadRequestException(
            `You already have approved planned annual leave on ${conflictDate}`,
          );
        }
      }
    }

    const conflicts = overlapping.filter((row) =>
      datesOverlap(
        parsed.startDate,
        parsed.endDate,
        row.startDate,
        row.endDate,
      ),
    );
    if (conflicts.length === 0) {
      return;
    }

    const parsedIsShort = isShortDurationLeave(
      parsed.type,
      parsed.shortLeaveDuration,
      parsed.isHalfDay,
    );

    if (parsedIsShort) {
      const blocking = conflicts.filter((row) =>
        occupiesFullDay(row.type, row.isHalfDay, row.shortLeaveDuration),
      );
      if (blocking.length > 0) {
        throw new BadRequestException(
          'Short leave cannot overlap an existing full-day or half-day leave',
        );
      }
      const shortHours = conflicts
        .filter((row) =>
          isShortDurationLeave(row.type, row.shortLeaveDuration, row.isHalfDay),
        )
        .reduce((sum, row) => sum + row.durationHours, 0);
      if (
        shortHours + parsed.durationHours >
        MAX_SHORT_LEAVE_HOURS_PER_DAY + 1e-6
      ) {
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
    db: TxClient | PrismaService = this.prisma,
  ) {
    const row = await db.leaveBalance.findUnique({
      where: {
        userId_year_leaveType: { userId, year, leaveType },
      },
    });
    if (!row) {
      return 0;
    }
    return round4(row.entitled - row.used - pendingDays);
  }

  private async remainingCompOff(
    userId: string,
    year: number,
    pendingDays: number,
    db: TxClient | PrismaService = this.prisma,
  ) {
    const row = await db.compOffBalance.findUnique({
      where: { userId_year: { userId, year } },
    });
    if (!row) {
      return round4(-pendingDays);
    }
    return round4(row.earnedDays - row.usedDays - pendingDays);
  }

  private async pendingDaysByType(
    userId: string,
    year: number,
    existingApplicant?: Applicant,
    db: TxClient | PrismaService = this.prisma,
  ) {
    const yearStart = parseDateOnly(`${year}-01-01`);
    const yearEnd = parseDateOnly(`${year}-12-31`);
    const rows = await db.leaveRequest.findMany({
      where: {
        userId,
        status: {
          in: [
            LeaveStatus.PENDING_SUPERVISOR,
            LeaveStatus.PENDING_HOD,
            LeaveStatus.PENDING_HR,
          ],
        },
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

    const applicant =
      existingApplicant ?? (await this.loadApplicant(userId, db));
    const managedHolidayKeys = await this.loadManagedHolidayKeys(
      yearStart,
      yearEnd,
      db,
      applicant.staffType,
    );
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
        managedHolidayKeys,
      });
      const hours = hoursByYear.get(year) ?? 0;
      if (hours <= 0) continue;
      const bucket = balanceBucket(row.type);
      pending.set(
        bucket,
        round4((pending.get(bucket) ?? 0) + hoursToDays(hours)),
      );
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
    const managedHolidayKeys = await this.loadManagedHolidayKeys(
      row.startDate,
      row.endDate,
      tx,
      applicant.staffType,
    );
    const hoursByYear = billedHoursByYear({
      type: row.type,
      startDate: row.startDate,
      endDate: row.endDate,
      isHalfDay: row.isHalfDay,
      shortLeaveDuration: row.shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
      managedHolidayKeys,
    });
    const bucket = balanceBucket(row.type);

    for (const [year, hours] of hoursByYear) {
      const days = hoursToDays(hours);
      if (days <= 0) continue;
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "leave_balances" WHERE "userId" = ${row.userId} AND year = ${year} AND "leaveType"::text = ${bucket} FOR UPDATE`;
      }

      const existingBalance = await tx.leaveBalance.findUnique({
        where: {
          userId_year_leaveType: {
            userId: row.userId,
            year,
            leaveType: bucket,
          },
        },
        select: { entitled: true, used: true },
      });
      if (!existingBalance) {
        throw new BadRequestException(
          `Applicant is no longer eligible for ${LEAVE_TYPE_LABELS[row.type]} in ${year}`,
        );
      }
      if (
        bucket !== LeaveType.NO_PAY &&
        round4(existingBalance.used + days) > round4(existingBalance.entitled)
      ) {
        throw new BadRequestException(
          `Insufficient ${LEAVE_TYPE_LABELS[row.type]} balance in ${year} to approve this request`,
        );
      }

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
        await tx.compOffBalance.upsert({
          where: { userId_year: { userId: row.userId, year } },
          create: { userId: row.userId, year, earnedDays: 0, usedDays: days },
          update: { usedDays: { increment: days } },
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
    const managedHolidayKeys = await this.loadManagedHolidayKeys(
      row.startDate,
      row.endDate,
      tx,
      applicant.staffType,
    );
    const hoursByYear = billedHoursByYear({
      type: row.type,
      startDate: row.startDate,
      endDate: row.endDate,
      isHalfDay: row.isHalfDay,
      shortLeaveDuration: row.shortLeaveDuration,
      staffType: applicant.staffType,
      schedules: applicant.workSchedules,
      managedHolidayKeys,
    });
    const bucket = balanceBucket(row.type);

    for (const [year, hours] of hoursByYear) {
      const days = hoursToDays(hours);
      if (days <= 0) continue;

      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "leave_balances" WHERE "userId" = ${row.userId} AND year = ${year} AND "leaveType"::text = ${bucket} FOR UPDATE`;
      }
      const existingBalance = await tx.leaveBalance.findUnique({
        where: {
          userId_year_leaveType: {
            userId: row.userId,
            year,
            leaveType: bucket,
          },
        },
        select: { used: true },
      });
      if (existingBalance) {
        const nextUsed = Math.max(0, round4(existingBalance.used - days));
        await tx.leaveBalance.update({
          where: {
            userId_year_leaveType: {
              userId: row.userId,
              year,
              leaveType: bucket,
            },
          },
          data: { used: nextUsed },
        });
      }

      if (bucket === LeaveType.COMP_OFF) {
        const current = await tx.compOffBalance.findUnique({
          where: { userId_year: { userId: row.userId, year } },
          select: { id: true, usedDays: true },
        });
        if (current) {
          await tx.compOffBalance.update({
            where: { id: current.id },
            data: { usedDays: Math.max(0, round4(current.usedDays - days)) },
          });
        }
      }
    }
  }

  private async requirePendingForSupervisor(id: string, actorUserId: string) {
    const actor = await this.loadActor(actorUserId);
    if (actor.status && INACTIVE_EMPLOYMENT_STATUSES.includes(actor.status)) {
      throw new ForbiddenException('Inactive accounts cannot decide leave');
    }
    const row = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            role: true,
            status: true,
            supervisorId: true,
            supervisor: { select: { status: true } },
            departmentId: true,
          },
        },
      },
    });
    if (!row) {
      throw new NotFoundException(`Leave request ${id} not found`);
    }
    if (
      row.user.status &&
      INACTIVE_EMPLOYMENT_STATUSES.includes(row.user.status)
    ) {
      throw new BadRequestException(
        'Cannot decide leave for an inactive staff member',
      );
    }
    if (row.userId === actorUserId) {
      throw new ForbiddenException('You cannot approve your own leave');
    }
    const supervisorMissingOrInactive =
      !row.user.supervisorId ||
      (row.user.supervisor?.status &&
        INACTIVE_EMPLOYMENT_STATUSES.includes(row.user.supervisor.status));
    const canActAsFallbackCoo =
      actor.role === Role.COO && supervisorMissingOrInactive;
    if (row.user.supervisorId !== actorUserId && !canActAsFallbackCoo) {
      throw new ForbiddenException(
        'You can only act on leave from staff who report to you',
      );
    }
    if (
      row.status !== LeaveStatus.PENDING_SUPERVISOR &&
      row.status !== LeaveStatus.PENDING_HOD
    ) {
      throw new BadRequestException(
        'This leave is not waiting for supervisor approval',
      );
    }
    return row;
  }

  private async loadActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        departmentId: true,
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  /**
   * If an employee/deputy/HOD has no active supervisor, attach the active department HOD
   * (or Deputy HOD / COO fallback) so leave approvals are never deadlocked.
   */
  private async ensureApplicantSupervisorLink(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        supervisorId: true,
        supervisor: { select: { status: true } },
        departmentId: true,
        isSystemAdmin: true,
      },
    });
    if (!user || user.isSystemAdmin) return;
    const hasActiveSupervisor =
      Boolean(user.supervisorId) &&
      (!user.supervisor?.status ||
        !INACTIVE_EMPLOYMENT_STATUSES.includes(user.supervisor.status));
    if (hasActiveSupervisor) return;

    let nextSupervisorId: string | null = null;
    if (reportsToDepartmentHod(user.role)) {
      nextSupervisorId = await findActiveDepartmentHodId(
        this.prisma,
        user.departmentId,
        user.id,
      );
      if (!nextSupervisorId && user.departmentId) {
        const deputy = await this.prisma.user.findFirst({
          where: {
            departmentId: user.departmentId,
            role: Role.DEPUTY_HOD,
            status: { notIn: [...INACTIVE_EMPLOYMENT_STATUSES] },
            id: { not: user.id },
          },
          select: { id: true },
        });
        nextSupervisorId = deputy?.id ?? null;
      }
    }
    if (!nextSupervisorId) {
      const coo = await this.prisma.user.findFirst({
        where: {
          role: Role.COO,
          status: { notIn: [...INACTIVE_EMPLOYMENT_STATUSES] },
          id: { not: user.id },
        },
        select: { id: true },
      });
      nextSupervisorId = coo?.id ?? null;
    }
    if (!nextSupervisorId) return;

    await this.prisma.user.update({
      where: { id: user.id },
      data: { supervisorId: nextSupervisorId },
    });
  }

  private async rejectPending(
    id: string,
    _row: {
      userId: string;
      type: LeaveType;
      startDate: Date;
      endDate: Date;
      isHalfDay: boolean;
      shortLeaveDuration: ShortLeaveDuration | null;
      balanceDeducted: boolean;
    },
    rejectionReason: string,
    rejectedByHodId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "leave_requests" WHERE id = ${id} FOR UPDATE`;
      }
      const locked = await tx.leaveRequest.findUnique({
        where: { id },
      });
      if (
        !locked ||
        (locked.status !== LeaveStatus.PENDING_SUPERVISOR &&
          locked.status !== LeaveStatus.PENDING_HOD &&
          locked.status !== LeaveStatus.PENDING_HR)
      ) {
        throw new BadRequestException(
          'This leave request has already been processed',
        );
      }
      if (locked.balanceDeducted) {
        const applicant = await this.loadApplicant(locked.userId, tx);
        await this.reverseDeduction(tx, locked, applicant);
      }
      return tx.leaveRequest.update({
        where: { id },
        data: {
          status: LeaveStatus.REJECTED,
          rejectionReason,
          balanceDeducted: false,
          // Record who declined (without setting hodApprovedAt, which means approved).
          ...(rejectedByHodId ? { hodApprovedById: rejectedByHodId } : {}),
        },
        include: requestInclude,
      });
    });
  }

  private publishLeave(
    event:
      'leave.created' | 'leave.approved' | 'leave.rejected' | 'leave.cancelled',
    row: LeaveRequestWithUser,
  ) {
    void this.publishLeaveAsync(event, row);
  }

  private async publishLeaveAsync(
    event:
      'leave.created' | 'leave.approved' | 'leave.rejected' | 'leave.cancelled',
    row: LeaveRequestWithUser,
  ) {
    try {
      let supervisorId = row.user.supervisorId;
      if (
        (!supervisorId || supervisorId === row.userId) &&
        row.user.role !== Role.HOD
      ) {
        supervisorId = await findActiveDepartmentHodId(
          this.prisma,
          row.user.department?.id,
          row.userId,
        );
      }
      const audience = [row.userId];
      if (supervisorId && supervisorId !== row.userId)
        audience.push(supervisorId);
      this.realtime.emitToUsers(audience, event, {
        leaveRequestId: row.id,
        userId: row.userId,
        supervisorId: supervisorId ?? null,
        status: row.status,
        type: row.type,
        startDate: row.startDate.toISOString(),
        endDate: row.endDate.toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'emit failed';
      this.logger.warn(`Leave change was not pushed (${event}): ${message}`);
    }
  }

  private async notifyLeave(
    userId: string,
    type: NotificationType,
    title: string,
    message: string,
    leaveRequestId: string,
  ) {
    await this.notifications.safeCreate(
      {
        userId,
        type,
        title,
        message,
        leaveRequestId,
      },
      { skipEntityCheck: true, context: `leave.${type}` },
    );
  }

  private async resolveApproverId(row: LeaveRequestWithUser) {
    let supervisorId = row.user.supervisorId;
    if (!supervisorId || supervisorId === row.userId) {
      supervisorId = await findActiveDepartmentHodId(
        this.prisma,
        row.user.department?.id,
        row.userId,
      );
    }
    if (!supervisorId || supervisorId === row.userId) {
      const coo = await this.prisma.user.findFirst({
        where: {
          role: Role.COO,
          status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
          id: { not: row.userId },
        },
        select: { id: true },
      });
      supervisorId = coo?.id ?? null;
    }
    return supervisorId;
  }

  private async notifyApproversOnSubmit(row: LeaveRequestWithUser) {
    const applicantName = formatPersonName(row.user);
    const leaveLabel = LEAVE_TYPE_LABELS[row.type];
    const span = formatLeaveSpan(row.startDate, row.endDate);
    const message = `${applicantName} has applied for ${leaveLabel} (${span}).`;

    const supervisorId = await this.resolveApproverId(row);
    if (supervisorId && supervisorId !== row.userId) {
      await this.notifyLeave(
        supervisorId,
        NotificationType.LEAVE_SUBMITTED,
        'New leave request',
        message,
        row.id,
      );
    }

    // HR always gets a copy (view-only register).
    await this.notifyActiveHrUsers(
      row.userId,
      NotificationType.LEAVE_SUBMITTED,
      'New leave request',
      message,
      row.id,
    );
  }

  private async notifyApproversOnCancel(row: LeaveRequestWithUser) {
    const applicantName = formatPersonName(row.user);
    const leaveLabel = LEAVE_TYPE_LABELS[row.type];
    const span = formatLeaveSpan(row.startDate, row.endDate);
    const message = `${applicantName} cancelled their pending ${leaveLabel} request (${span}).`;

    const supervisorId = await this.resolveApproverId(row);
    if (supervisorId && supervisorId !== row.userId) {
      await this.notifyLeave(
        supervisorId,
        NotificationType.LEAVE_CANCELLED,
        'Leave request cancelled',
        message,
        row.id,
      );
    }

    await this.notifyActiveHrUsers(
      row.userId,
      NotificationType.LEAVE_CANCELLED,
      'Leave request cancelled',
      message,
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
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        id: { not: excludeUserId },
      },
      select: { id: true },
    });
    await this.notifications.safeCreateMany(
      hrs.map((hr) => ({
        userId: hr.id,
        type,
        title,
        message,
        leaveRequestId,
      })),
      { skipEntityCheck: true, context: `leave.hr.${type}` },
    );
  }

  private async loadApplicant(
    userId: string,
    tx?: TxClient,
  ): Promise<Applicant> {
    const client = tx ?? this.prisma;
    const user = await client.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        status: true,
        isSystemAdmin: true,
        gender: true,
        maritalStatus: true,
        staffType: true,
        joinedAt: true,
        workSchedules: {
          select: { dayOfWeek: true, isWorking: true },
        },
        shift: {
          select: { startTime: true, endTime: true },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  /**
   * Legacy cleanup (safe for balances/history):
   * - PENDING_HR with HOD stamp → APPROVED + deduct once
   * - PENDING_HR without stamp / PENDING_HOD → PENDING_SUPERVISOR
   */
  private async migrateLegacyPendingStatuses() {
    if (this.legacyLeaveMigrated) return;
    if (this.legacyMigrationPromise) {
      return this.legacyMigrationPromise;
    }

    const run = (async () => {
      const leftover = await this.prisma.leaveRequest.count({
        where: {
          status: { in: [LeaveStatus.PENDING_HOD, LeaveStatus.PENDING_HR] },
        },
      });
      if (leftover === 0) {
        this.legacyLeaveMigrated = true;
        return;
      }

      await this.prisma.leaveRequest.updateMany({
        where: { status: LeaveStatus.PENDING_HOD },
        data: { status: LeaveStatus.PENDING_SUPERVISOR },
      });
      await this.prisma.leaveRequest.updateMany({
        where: { status: LeaveStatus.PENDING_HR, hodApprovedAt: null },
        data: { status: LeaveStatus.PENDING_SUPERVISOR },
      });

      const stamped = await this.prisma.leaveRequest.findMany({
        where: { status: LeaveStatus.PENDING_HR, hodApprovedAt: { not: null } },
        select: {
          id: true,
          userId: true,
          type: true,
          startDate: true,
          endDate: true,
          isHalfDay: true,
          shortLeaveDuration: true,
          balanceDeducted: true,
          hodApprovedAt: true,
          hodApprovedById: true,
        },
      });

      for (const row of stamped) {
        await this.prisma.$transaction(async (tx) => {
          // Atomically claim the row before deducting balances to prevent double-deduction races.
          const claimed = await tx.leaveRequest.updateMany({
            where: { id: row.id, status: LeaveStatus.PENDING_HR },
            data: {
              status: LeaveStatus.APPROVED,
              balanceDeducted: true,
            },
          });
          if (claimed.count === 0) return;
          if (!row.balanceDeducted) {
            const applicant = await this.loadApplicant(row.userId, tx);
            await this.deductBalances(tx, row, applicant);
          }
        });
      }

      this.legacyLeaveMigrated = true;
    })();

    this.legacyMigrationPromise = run;
    try {
      await run;
    } finally {
      this.legacyMigrationPromise = null;
    }
  }

  private async listWithoutAttachments(input: {
    where: Prisma.LeaveRequestWhereInput;
    orderBy: Prisma.LeaveRequestOrderByWithRelationInput[];
    take?: number;
  }) {
    const rows = await this.prisma.leaveRequest.findMany({
      where: input.where,
      omit: { attachmentUrl: true },
      include: requestInclude,
      orderBy: input.orderBy,
      take: input.take ?? 500,
    });
    if (rows.length === 0) return [];

    const withFiles = await this.prisma.leaveRequest.findMany({
      where: {
        id: { in: rows.map((row) => row.id) },
        attachmentUrl: { not: null },
      },
      select: { id: true },
    });
    const attached = new Set(withFiles.map((row) => row.id));

    return rows.map((row) => ({
      ...this.toResponse({ ...row, attachmentUrl: null }),
      hasAttachment: attached.has(row.id),
    }));
  }

  private toResponse(row: LeaveRequestWithUser) {
    const { user, ...rest } = row;
    const { _count, ...publicUser } = user;
    return {
      ...rest,
      user: publicUser,
      billedDays: hoursToDays(row.durationHours),
      skipsHodApproval: false,
      hasAttachment: Boolean(row.attachmentUrl),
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
