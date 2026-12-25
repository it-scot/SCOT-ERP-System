import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnualLeaveSubmissionStatus,
  ManagedHolidayType,
  NotificationType,
  Prisma,
  Role,
  StaffType,
} from '@prisma/client';
import {
  INACTIVE_EMPLOYMENT_STATUSES,
  activeResignationLastDays,
} from '../common/exit-cleanup';
import { holidayAudiencesForStaffType } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { ACTIVE_EMPLOYMENT_STATUSES } from '../common/role-limits';
import { annualEntitlement } from '../hr/leave-entitlement';
import { statutoryHolidaysForYear } from '../hr/holidays';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  defaultAnnualSubmissionDeadline,
  validateAnnualLeaveDates,
} from './annual-leave-submission.rules';
import {
  OpenAnnualLeaveWindowDto,
  RejectAnnualLeaveSubmissionDto,
  ReviewAnnualLeaveSubmissionDto,
  SubmitAnnualLeaveDto,
} from './dto/annual-leave-submission.dto';
import { parseDateOnly, todayInColombo, utcDateKey } from './leave-rules';

const submissionInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      email: true,
      staffType: true,
      role: true,
      workSchedules: { select: { dayOfWeek: true, isWorking: true } },
      department: { select: { id: true, name: true, code: true } },
    },
  },
  reviewedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
    },
  },
} satisfies Prisma.AnnualLeaveSubmissionInclude;

@Injectable()
export class AnnualLeaveSubmissionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private defaultTargetYear(): number {
    return todayInColombo().getUTCFullYear() + 1;
  }

  private async requireHr(actorUserId: string, actorRole: Role) {
    if (actorRole !== Role.HR) {
      throw new ForbiddenException(
        'Only HR can manage annual leave submissions',
      );
    }
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true, isSystemAdmin: true },
    });
    if (!actor || actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can perform this action');
    }
    return actor;
  }

  private async loadManagedHolidaysForYear(
    year: number,
    staffType?: StaffType | null,
  ) {
    const start = parseDateOnly(`${year}-01-01`);
    const end = parseDateOnly(`${year}-12-31`);
    const rows = await this.prisma.managedHoliday.findMany({
      where: {
        date: { gte: start, lte: end },
        type: { not: ManagedHolidayType.EVENT },
        ...(staffType
          ? { audience: { in: holidayAudiencesForStaffType(staffType) } }
          : {}),
      },
      select: { date: true, name: true, type: true },
    });
    const keys = new Set<string>();
    const namesByDate: Record<string, string> = {};
    const kindsByDate: Record<string, 'poya' | 'public' | 'company'> = {};
    for (const row of rows) {
      const key = utcDateKey(row.date);
      keys.add(key);
      namesByDate[key] = row.name;
      kindsByDate[key] = row.type === 'COMPANY_DECLARED' ? 'company' : 'public';
    }
    return { keys, namesByDate, kindsByDate };
  }

  async getWindow(targetYear?: number) {
    const year = targetYear ?? this.defaultTargetYear();
    const window = await this.prisma.annualLeaveWindow.findUnique({
      where: { targetYear: year },
      include: {
        openedBy: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
          },
        },
        _count: { select: { submissions: true } },
      },
    });

    return {
      targetYear: year,
      defaultDeadline: defaultAnnualSubmissionDeadline(year),
      window: window
        ? {
            id: window.id,
            targetYear: window.targetYear,
            deadline: utcDateKey(window.deadline),
            isOpen: window.isOpen,
            openedAt: window.openedAt.toISOString(),
            openedByName: formatPersonName(window.openedBy),
            submissionCount: window._count.submissions,
          }
        : null,
    };
  }

  async openOrUpdateWindow(dto: OpenAnnualLeaveWindowDto) {
    const actor = await this.requireHr(dto.actorUserId, dto.actorRole);
    const deadlineDate = parseDateOnly(dto.deadline, 'deadline');
    const isOpen = dto.isOpen ?? true;

    const existing = await this.prisma.annualLeaveWindow.findUnique({
      where: { targetYear: dto.targetYear },
    });

    const wasClosedOrMissing = !existing || !existing.isOpen;

    const window = await this.prisma.annualLeaveWindow.upsert({
      where: { targetYear: dto.targetYear },
      create: {
        targetYear: dto.targetYear,
        deadline: deadlineDate,
        isOpen,
        openedById: actor.id,
      },
      update: {
        deadline: deadlineDate,
        isOpen,
        openedById: actor.id,
      },
      include: {
        openedBy: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
          },
        },
        _count: { select: { submissions: true } },
      },
    });

    let notifiedCount = 0;
    if (isOpen && wasClosedOrMissing) {
      const employees = await this.prisma.user.findMany({
        where: {
          isSystemAdmin: false,
          status: { in: ACTIVE_EMPLOYMENT_STATUSES },
        },
        select: { id: true },
      });
      const deadlineLabel = utcDateKey(deadlineDate);
      if (employees.length > 0) {
        await this.notifications.createMany(
          employees.map((emp) => ({
            userId: emp.id,
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_OPENED,
            title: `${dto.targetYear} Annual Leave Submission Open`,
            message: `HR opened ${dto.targetYear} annual leave submission. Submit your planned dates by ${deadlineLabel}.`,
          })),
        );
        notifiedCount = employees.length;
      }
    } else if (!isOpen && existing?.isOpen) {
      const employees = await this.prisma.user.findMany({
        where: {
          isSystemAdmin: false,
          status: { in: ACTIVE_EMPLOYMENT_STATUSES },
        },
        select: { id: true },
      });
      if (employees.length > 0) {
        await this.notifications.createMany(
          employees.map((emp) => ({
            userId: emp.id,
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_OPENED,
            title: `${dto.targetYear} Annual Leave Submission Closed`,
            message: `Annual leave submission for ${dto.targetYear} is now closed.`,
          })),
        );
        notifiedCount = employees.length;
      }
    }

    return {
      targetYear: window.targetYear,
      notifiedCount,
      window: {
        id: window.id,
        targetYear: window.targetYear,
        deadline: utcDateKey(window.deadline),
        isOpen: window.isOpen,
        openedAt: window.openedAt.toISOString(),
        openedByName: formatPersonName(window.openedBy),
        submissionCount: window._count.submissions,
      },
    };
  }

  async getMine(userId: string, targetYear?: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        joinedAt: true,
        staffType: true,
        isSystemAdmin: true,
        workSchedules: { select: { dayOfWeek: true, isWorking: true } },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const year = targetYear ?? this.defaultTargetYear();
    const [windowRow, submission, managed] = await Promise.all([
      this.prisma.annualLeaveWindow.findUnique({
        where: { targetYear: year },
      }),
      this.prisma.annualLeaveSubmission.findUnique({
        where: { userId_targetYear: { userId, targetYear: year } },
        include: submissionInclude,
      }),
      this.loadManagedHolidaysForYear(year, user.staffType),
    ]);

    const entitledDays = user.joinedAt
      ? annualEntitlement(user.joinedAt, year)
      : 0;
    const statutoryEntries = statutoryHolidaysForYear(year);
    const holidayNames: Record<string, string> = {};
    const holidayKinds: Record<string, 'poya' | 'public' | 'company'> = {};
    for (const entry of statutoryEntries) {
      holidayNames[entry.date] = entry.name;
      holidayKinds[entry.date] = entry.kind;
    }
    for (const [dateKey, name] of Object.entries(managed.namesByDate)) {
      holidayNames[dateKey] = holidayNames[dateKey]
        ? `${holidayNames[dateKey]} · ${name}`
        : name;
      holidayKinds[dateKey] = managed.kindsByDate[dateKey] ?? 'company';
    }
    const holidays = [
      ...new Set([...statutoryEntries.map((e) => e.date), ...managed.keys]),
    ].sort();

    return {
      targetYear: year,
      entitledDays,
      holidays,
      holidayNames,
      holidayKinds,
      schedules: user.workSchedules,
      staffType: user.staffType,
      window: windowRow
        ? {
            id: windowRow.id,
            targetYear: windowRow.targetYear,
            deadline: utcDateKey(windowRow.deadline),
            isOpen: windowRow.isOpen,
            openedAt: windowRow.openedAt.toISOString(),
          }
        : null,
      submission: submission ? this.serializeSubmission(submission) : null,
    };
  }

  async submit(dto: SubmitAnnualLeaveDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        joinedAt: true,
        status: true,
        staffType: true,
        isSystemAdmin: true,
        workSchedules: { select: { dayOfWeek: true, isWorking: true } },
      },
    });
    if (
      !user ||
      user.isSystemAdmin ||
      (user.status && INACTIVE_EMPLOYMENT_STATUSES.includes(user.status))
    ) {
      throw new NotFoundException('Active staff member not found');
    }

    const lastDays = await activeResignationLastDays(this.prisma, [user.id]);
    const lastDay = lastDays.get(user.id);
    if (lastDay) {
      const pastDate = dto.dates.find((d) => d > lastDay);
      if (pastDate) {
        throw new BadRequestException(
          `Annual leave dates cannot be scheduled after your last working day (${lastDay}).`,
        );
      }
    }

    const window = await this.prisma.annualLeaveWindow.findUnique({
      where: { targetYear: dto.targetYear },
    });
    if (!window || !window.isOpen) {
      throw new BadRequestException(
        `Annual leave submission for ${dto.targetYear} is not currently open`,
      );
    }

    const today = todayInColombo();
    if (today.getTime() > window.deadline.getTime()) {
      throw new BadRequestException(
        `The submission deadline (${utcDateKey(window.deadline)}) has passed`,
      );
    }

    const existing = await this.prisma.annualLeaveSubmission.findUnique({
      where: {
        userId_targetYear: { userId: user.id, targetYear: dto.targetYear },
      },
    });
    if (existing && existing.status === AnnualLeaveSubmissionStatus.APPROVED) {
      throw new BadRequestException(
        'Your annual leave submission is already approved and cannot be changed',
      );
    }

    const entitledDays = user.joinedAt
      ? annualEntitlement(user.joinedAt, dto.targetYear)
      : 0;
    if (entitledDays <= 0) {
      throw new BadRequestException(
        `You have no annual leave entitlement for ${dto.targetYear}`,
      );
    }

    const managed = await this.loadManagedHolidaysForYear(
      dto.targetYear,
      user.staffType,
    );
    const check = validateAnnualLeaveDates({
      targetYear: dto.targetYear,
      dates: dto.dates,
      entitledDays,
      staffType: user.staffType,
      schedules: user.workSchedules,
      managedHolidayKeys: managed.keys,
    });
    if (!check.ok) {
      throw new BadRequestException(check.error);
    }

    const saved = existing
      ? await this.prisma.annualLeaveSubmission.update({
          where: { id: existing.id },
          data: {
            windowId: window.id,
            dates: check.dates,
            totalDays: check.dates.length,
            entitledDays,
            status: AnnualLeaveSubmissionStatus.PENDING,
            note: dto.note?.trim() || null,
            rejectionReason: null,
            reviewedById: null,
            reviewedAt: null,
            submittedAt: new Date(),
          },
          include: submissionInclude,
        })
      : await this.prisma.annualLeaveSubmission.create({
          data: {
            windowId: window.id,
            userId: user.id,
            targetYear: dto.targetYear,
            dates: check.dates,
            totalDays: check.dates.length,
            entitledDays,
            status: AnnualLeaveSubmissionStatus.PENDING,
            note: dto.note?.trim() || null,
          },
          include: submissionInclude,
        });

    const hrAdmins = await this.prisma.user.findMany({
      where: {
        role: Role.HR,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });
    if (hrAdmins.length > 0) {
      const staffName = formatPersonName(user);
      await this.notifications.safeCreateMany(
        hrAdmins
          .filter((hr) => hr.id !== user.id)
          .map((hr) => ({
            userId: hr.id,
            type: NotificationType.ANNUAL_LEAVE_SUBMISSION_SUBMITTED,
            title: `${dto.targetYear} Annual Leave Submitted`,
            message: `${staffName} ${existing ? 'resubmitted' : 'submitted'} ${check.dates.length} annual leave day${check.dates.length === 1 ? '' : 's'} for ${dto.targetYear}.`,
          })),
        { skipEntityCheck: true, context: 'annual-leave.submit' },
      );
    }

    return this.serializeSubmission(saved);
  }

  async listForHr(
    actorUserId: string,
    targetYear?: number,
    status?: AnnualLeaveSubmissionStatus,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true },
    });
    if (!actor || actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can view annual leave submissions');
    }

    const year = targetYear ?? this.defaultTargetYear();
    const [windowInfo, rows, managed] = await Promise.all([
      this.getWindow(year),
      this.prisma.annualLeaveSubmission.findMany({
        where: {
          targetYear: year,
          ...(status ? { status } : {}),
        },
        include: submissionInclude,
        orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
      }),
      this.loadManagedHolidaysForYear(year),
    ]);

    const statutoryEntries = statutoryHolidaysForYear(year);
    const holidayNames: Record<string, string> = {};
    const holidayKinds: Record<string, 'poya' | 'public' | 'company'> = {};
    for (const entry of statutoryEntries) {
      holidayNames[entry.date] = entry.name;
      holidayKinds[entry.date] = entry.kind;
    }
    for (const [dateKey, name] of Object.entries(managed.namesByDate)) {
      holidayNames[dateKey] = holidayNames[dateKey]
        ? `${holidayNames[dateKey]} · ${name}`
        : name;
      holidayKinds[dateKey] = managed.kindsByDate[dateKey] ?? 'company';
    }
    const holidays = [
      ...new Set([...statutoryEntries.map((e) => e.date), ...managed.keys]),
    ].sort();

    return {
      ...windowInfo,
      holidays,
      holidayNames,
      holidayKinds,
      items: rows.map((row) => this.serializeSubmission(row)),
    };
  }

  async approve(id: string, dto: ReviewAnnualLeaveSubmissionDto) {
    const actor = await this.requireHr(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.annualLeaveSubmission.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Annual leave submission not found');
    }
    if (row.status !== AnnualLeaveSubmissionStatus.PENDING) {
      throw new BadRequestException('Only pending submissions can be approved');
    }

    const updated = await this.prisma.annualLeaveSubmission.update({
      where: { id },
      data: {
        status: AnnualLeaveSubmissionStatus.APPROVED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
      include: submissionInclude,
    });

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_SUBMISSION_APPROVED,
      title: `${row.targetYear} Annual Leave Approved`,
      message: `HR approved your ${row.targetYear} annual leave plan (${row.totalDays} day${row.totalDays === 1 ? '' : 's'}).`,
    });

    return this.serializeSubmission(updated);
  }

  async reject(id: string, dto: RejectAnnualLeaveSubmissionDto) {
    const actor = await this.requireHr(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.annualLeaveSubmission.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Annual leave submission not found');
    }
    if (row.status !== AnnualLeaveSubmissionStatus.PENDING) {
      throw new BadRequestException('Only pending submissions can be rejected');
    }

    const reason = dto.rejectionReason.trim();
    const updated = await this.prisma.annualLeaveSubmission.update({
      where: { id },
      data: {
        status: AnnualLeaveSubmissionStatus.REJECTED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        rejectionReason: reason,
      },
      include: submissionInclude,
    });

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_SUBMISSION_REJECTED,
      title: `${row.targetYear} Annual Leave Rejected`,
      message: `HR rejected your ${row.targetYear} annual leave plan: "${reason}". You can update and resubmit.`,
    });

    return this.serializeSubmission(updated);
  }

  private serializeSubmission(
    row: Prisma.AnnualLeaveSubmissionGetPayload<{
      include: typeof submissionInclude;
    }>,
  ) {
    return {
      id: row.id,
      windowId: row.windowId,
      userId: row.userId,
      targetYear: row.targetYear,
      dates: row.dates,
      totalDays: row.totalDays,
      entitledDays: row.entitledDays,
      status: row.status,
      note: row.note,
      rejectionReason: row.rejectionReason,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewedBy: row.reviewedBy
        ? {
            id: row.reviewedBy.id,
            name: formatPersonName(row.reviewedBy),
          }
        : null,
      submittedAt: row.submittedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      user: row.user
        ? {
            id: row.user.id,
            name: formatPersonName(row.user),
            employeeId: row.user.employeeId,
            email: row.user.email,
            staffType: row.user.staffType,
            workSchedules: row.user.workSchedules,
            department: row.user.department,
          }
        : undefined,
    };
  }
}
