import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnualLeaveSubmissionStatus,
  LeaveStatus,
  LeaveType,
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
import { findActiveDepartmentHodId } from '../common/department-hod';
import { holidayAudiencesForStaffType } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { ACTIVE_EMPLOYMENT_STATUSES } from '../common/role-limits';
import { annualEntitlement } from '../hr/leave-entitlement';
import { statutoryHolidaysForYear } from '../hr/holidays';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  type AnnualLeaveQuarterBlock,
  computeAnnualLeaveQuarters,
  defaultAnnualSubmissionDeadline,
  describeAnnualEntitlement,
  validateAnnualLeaveDates,
  validateQuarterChangeDates,
} from './annual-leave-submission.rules';
import {
  OpenAnnualLeaveWindowDto,
  RejectAnnualLeaveSubmissionDto,
  RequestAnnualLeaveChangeDto,
  ReviewAnnualLeaveSubmissionDto,
  SubmitAnnualLeaveDto,
} from './dto/annual-leave-submission.dto';
import {
  eachUtcDate,
  parseDateOnly,
  todayInColombo,
  utcDateKey,
} from './leave-rules';

const submissionInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      email: true,
      joinedAt: true,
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

  private normalizeBlockedPeriods(
    targetYear: number,
    blockedMonths?: number[],
    blockedDates?: string[],
  ) {
    const months = [
      ...new Set(
        (blockedMonths ?? []).filter(
          (m) => Number.isInteger(m) && m >= 1 && m <= 12,
        ),
      ),
    ].sort((a, b) => a - b);

    const dates = [
      ...new Set(
        (blockedDates ?? [])
          .map((raw) => {
            try {
              const d = parseDateOnly(raw, 'blockedDate');
              return d.getUTCFullYear() === targetYear ? utcDateKey(d) : null;
            } catch {
              return null;
            }
          })
          .filter((v): v is string => Boolean(v)),
      ),
    ].sort();

    return { blockedMonths: months, blockedDates: dates };
  }

  private async loadConfirmedAnnualDateSet(
    userId: string,
    targetYear: number,
  ): Promise<Set<string>> {
    if (!this.prisma.leaveRequest?.findMany) return new Set();
    const start = parseDateOnly(`${targetYear}-01-01`);
    const end = parseDateOnly(`${targetYear}-12-31`);
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        userId,
        type: LeaveType.ANNUAL,
        status: {
          in: [
            LeaveStatus.APPROVED,
            LeaveStatus.PENDING_SUPERVISOR,
            LeaveStatus.PENDING_HOD,
            LeaveStatus.PENDING_HR,
          ],
        },
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: { startDate: true, endDate: true },
    });
    const set = new Set<string>();
    for (const req of requests) {
      for (const day of eachUtcDate(req.startDate, req.endDate)) {
        if (day.getUTCFullYear() === targetYear) {
          set.add(utcDateKey(day));
        }
      }
    }
    return set;
  }

  private async dispatchDueQuarterReminders(input: {
    submissionId: string;
    userId: string;
    targetYear: number;
    notifiedReminderKeys: string[];
    quarters: AnnualLeaveQuarterBlock[];
  }): Promise<void> {
    const alreadySent = new Set(input.notifiedReminderKeys ?? []);
    const toNotify = input.quarters.filter(
      (q) => q.isReminderDue && !alreadySent.has(q.reminderKey),
    );
    if (toNotify.length === 0) return;

    const nextKeys = [...alreadySent, ...toNotify.map((q) => q.reminderKey)];
    try {
      // Atomic optimistic claim so concurrent GET /mine + GET /reminders never double-notify
      if (typeof this.prisma.annualLeaveSubmission?.updateMany === 'function') {
        const claimed = await this.prisma.annualLeaveSubmission.updateMany({
          where: {
            id: input.submissionId,
            notifiedReminderKeys: { equals: input.notifiedReminderKeys ?? [] },
          },
          data: { notifiedReminderKeys: nextKeys },
        });
        if (claimed.count === 0) return;
      } else {
        await this.prisma.annualLeaveSubmission.update({
          where: { id: input.submissionId },
          data: { notifiedReminderKeys: nextKeys },
        });
      }
    } catch {
      return;
    }

    await this.notifications.safeCreateMany(
      toNotify.map((q) => ({
        userId: input.userId,
        type: NotificationType.ANNUAL_LEAVE_QUARTER_REMINDER,
        title: `Annual Leave Reminder — ${q.label}`,
        message: `Your annual leave (${q.label}) starts on ${q.startDate} (${q.workingDays} working day${q.workingDays === 1 ? '' : 's'}). Please proceed to apply for Quarter ${q.quarterIndex} in My Leaves, or request your 1-time change if needed.`,
      })),
      { skipEntityCheck: true, context: 'annual-leave.quarterReminder' },
    );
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
            blockedMonths: window.blockedMonths ?? [],
            blockedDates: window.blockedDates ?? [],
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

    const normalizedBlocked = this.normalizeBlockedPeriods(
      dto.targetYear,
      dto.blockedMonths ?? existing?.blockedMonths ?? [],
      dto.blockedDates ?? existing?.blockedDates ?? [],
    );

    const wasClosedOrMissing = !existing || !existing.isOpen;

    const window = await this.prisma.annualLeaveWindow.upsert({
      where: { targetYear: dto.targetYear },
      create: {
        targetYear: dto.targetYear,
        deadline: deadlineDate,
        isOpen,
        blockedMonths: normalizedBlocked.blockedMonths,
        blockedDates: normalizedBlocked.blockedDates,
        openedById: actor.id,
      },
      update: {
        deadline: deadlineDate,
        isOpen,
        blockedMonths: normalizedBlocked.blockedMonths,
        blockedDates: normalizedBlocked.blockedDates,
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
            message: `HR published ${dto.targetYear} annual leave submission. Submit your planned dates by ${deadlineLabel}.`,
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
        blockedMonths: window.blockedMonths ?? [],
        blockedDates: window.blockedDates ?? [],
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
    const [windowRow, submission, managed, confirmedSet] = await Promise.all([
      this.prisma.annualLeaveWindow.findUnique({
        where: { targetYear: year },
      }),
      this.prisma.annualLeaveSubmission.findUnique({
        where: { userId_targetYear: { userId, targetYear: year } },
        include: submissionInclude,
      }),
      this.loadManagedHolidaysForYear(year, user.staffType),
      this.loadConfirmedAnnualDateSet(userId, year),
    ]);

    const entitlementBasis = describeAnnualEntitlement(user.joinedAt, year);
    const entitledDays = entitlementBasis.entitledDays;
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

    const todayKey = utcDateKey(todayInColombo());
    const quarters =
      submission && submission.dates.length > 0
        ? computeAnnualLeaveQuarters({
            targetYear: year,
            dates: submission.dates,
            staffType: user.staffType,
            schedules: user.workSchedules,
            managedHolidayKeys: managed.keys,
            todayKey,
            confirmedAnnualDateSet: confirmedSet,
            changeCount: submission.changeCount ?? 0,
            pendingChangeQuarter: submission.pendingChangeQuarter ?? null,
            pendingChangeStatus: submission.pendingChangeStatus ?? null,
          })
        : [];

    if (
      submission &&
      submission.status === AnnualLeaveSubmissionStatus.APPROVED &&
      quarters.some((q) => q.isReminderDue)
    ) {
      await this.dispatchDueQuarterReminders({
        submissionId: submission.id,
        userId: user.id,
        targetYear: year,
        notifiedReminderKeys: submission.notifiedReminderKeys ?? [],
        quarters,
      });
    }

    const changeCount = submission?.changeCount ?? 0;

    return {
      targetYear: year,
      entitledDays,
      entitlementBasis,
      holidays,
      holidayNames,
      holidayKinds,
      blockedMonths: windowRow?.blockedMonths ?? [],
      blockedDates: windowRow?.blockedDates ?? [],
      schedules: user.workSchedules,
      staffType: user.staffType,
      quarters,
      changeCount,
      remainingChanges: Math.max(0, 1 - changeCount),
      window: windowRow
        ? {
            id: windowRow.id,
            targetYear: windowRow.targetYear,
            deadline: utcDateKey(windowRow.deadline),
            isOpen: windowRow.isOpen,
            blockedMonths: windowRow.blockedMonths ?? [],
            blockedDates: windowRow.blockedDates ?? [],
            openedAt: windowRow.openedAt.toISOString(),
          }
        : null,
      submission: submission ? this.serializeSubmission(submission) : null,
    };
  }

  /**
   * Return the employee's active annual leave plan(s) with any due 1-month-prior
   * quarter reminders (checks current year AND next year so December reminders
   * for January annual leave quarters also trigger automatically every year).
   */
  async getReminders(userId: string, targetYear?: number) {
    const today = todayInColombo();
    const currentYear = targetYear ?? today.getUTCFullYear();
    const currentPlan = await this.getMine(userId, currentYear);

    const plans = [currentPlan];
    if (!targetYear && today.getUTCMonth() === 11) {
      const nextPlan = await this.getMine(userId, currentYear + 1);
      if (
        nextPlan.submission?.status === AnnualLeaveSubmissionStatus.APPROVED
      ) {
        plans.push(nextPlan);
      }
    }

    const dueReminders = plans.flatMap((plan) =>
      plan.submission?.status === AnnualLeaveSubmissionStatus.APPROVED
        ? plan.quarters
            .filter((q) => q.isReminderDue)
            .map((quarter) => ({
              targetYear: plan.targetYear,
              submissionId: plan.submission!.id,
              quarter,
              entitledDays: plan.entitledDays,
              entitlementBasis: plan.entitlementBasis,
              remainingChanges: plan.remainingChanges,
              changeCount: plan.changeCount,
              plan,
            }))
        : [],
    );

    return {
      today: utcDateKey(today),
      currentYear,
      currentPlan,
      dueReminders,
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
      blockedMonths: window.blockedMonths ?? [],
      blockedDates: window.blockedDates ?? [],
    });
    if (!check.ok) {
      throw new BadRequestException(check.error);
    }

    let saved;
    if (existing) {
      // Guard against concurrent HR approval so APPROVED is never overwritten back to PENDING.
      const updateData = {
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
      };
      if (typeof this.prisma.annualLeaveSubmission.updateMany === 'function') {
        const claimed = await this.prisma.annualLeaveSubmission.updateMany({
          where: {
            id: existing.id,
            status: { not: AnnualLeaveSubmissionStatus.APPROVED },
          },
          data: updateData,
        });
        if (claimed.count === 0) {
          throw new BadRequestException(
            'Your annual leave submission is already approved and cannot be changed',
          );
        }
        saved = await this.prisma.annualLeaveSubmission.findUniqueOrThrow({
          where: { id: existing.id },
          include: submissionInclude,
        });
      } else {
        saved = await this.prisma.annualLeaveSubmission.update({
          where: { id: existing.id },
          data: updateData,
          include: submissionInclude,
        });
      }
    } else {
      try {
        saved = await this.prisma.annualLeaveSubmission.create({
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
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new BadRequestException(
            'An annual leave submission for this year was already created — please refresh',
          );
        }
        throw error;
      }
    }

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

  /**
   * Read-only team annual leave plans for HOD, Deputy HOD, COO, or Supervisors
   * inside the Leave Approvals tab screen. Includes HR approval status, planned
   * quarters, and any pending or HR-approved 1-time quarter changes.
   */
  async listForSupervisor(
    actorUserId: string,
    targetYear?: number,
    status?: AnnualLeaveSubmissionStatus,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        role: true,
        isSystemAdmin: true,
        departmentId: true,
      },
    });
    if (!actor) {
      throw new NotFoundException('Approver account not found');
    }

    const year = targetYear ?? todayInColombo().getUTCFullYear();
    const leadsDepartment =
      actor.role === Role.HOD || actor.role === Role.DEPUTY_HOD;

    const teamMembers =
      actor.role === Role.HR
        ? await this.prisma.user.findMany({
            where: {
              isSystemAdmin: false,
              status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
            },
            select: { id: true },
          })
        : await this.prisma.user.findMany({
            where: {
              id: { not: actor.id },
              isSystemAdmin: false,
              status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
              OR: [
                { supervisorId: actor.id },
                ...(leadsDepartment && actor.departmentId
                  ? [{ departmentId: actor.departmentId }]
                  : []),
                ...(actor.role === Role.COO
                  ? [
                      { role: { in: [Role.HOD, Role.DEPUTY_HOD] } },
                      { supervisorId: null },
                    ]
                  : []),
              ],
            },
            select: { id: true },
          });

    const teamIds = teamMembers.map((m) => m.id);
    const [windowInfo, rows, managedAll, managedAcademic, managedNonAcademic] =
      await Promise.all([
        this.getWindow(year),
        teamIds.length > 0
          ? this.prisma.annualLeaveSubmission.findMany({
              where: {
                userId: { in: teamIds },
                targetYear: year,
                ...(status ? { status } : {}),
              },
              include: submissionInclude,
              orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
            })
          : Promise.resolve([]),
        this.loadManagedHolidaysForYear(year),
        this.loadManagedHolidaysForYear(year, StaffType.ACADEMIC),
        this.loadManagedHolidaysForYear(year, StaffType.NON_ACADEMIC),
      ]);

    const confirmedByUser = new Map<string, Set<string>>();
    if (teamIds.length > 0 && this.prisma.leaveRequest?.findMany) {
      const start = parseDateOnly(`${year}-01-01`);
      const end = parseDateOnly(`${year}-12-31`);
      const confirmedReqs = await this.prisma.leaveRequest.findMany({
        where: {
          userId: { in: teamIds },
          type: LeaveType.ANNUAL,
          status: {
            in: [
              LeaveStatus.APPROVED,
              LeaveStatus.PENDING_SUPERVISOR,
              LeaveStatus.PENDING_HOD,
              LeaveStatus.PENDING_HR,
            ],
          },
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { userId: true, startDate: true, endDate: true },
      });
      for (const req of confirmedReqs) {
        const set = confirmedByUser.get(req.userId) ?? new Set<string>();
        for (const day of eachUtcDate(req.startDate, req.endDate)) {
          if (day.getUTCFullYear() === year) set.add(utcDateKey(day));
        }
        confirmedByUser.set(req.userId, set);
      }
    }

    const statutoryEntries = statutoryHolidaysForYear(year);
    const holidayNames: Record<string, string> = {};
    const holidayKinds: Record<string, 'poya' | 'public' | 'company'> = {};
    for (const entry of statutoryEntries) {
      holidayNames[entry.date] = entry.name;
      holidayKinds[entry.date] = entry.kind;
    }
    for (const [dateKey, name] of Object.entries(managedAll.namesByDate)) {
      holidayNames[dateKey] = holidayNames[dateKey]
        ? `${holidayNames[dateKey]} · ${name}`
        : name;
      holidayKinds[dateKey] = managedAll.kindsByDate[dateKey] ?? 'company';
    }
    const holidays = [
      ...new Set([...statutoryEntries.map((e) => e.date), ...managedAll.keys]),
    ].sort();

    const todayKey = utcDateKey(todayInColombo());
    const items = rows.map((row) => {
      const serialized = this.serializeSubmission(row);
      const staffHolidayKeys =
        row.user?.staffType === StaffType.ACADEMIC
          ? managedAcademic.keys
          : managedNonAcademic.keys;
      const quarters =
        row.dates.length > 0 && row.user
          ? computeAnnualLeaveQuarters({
              targetYear: year,
              dates: row.dates,
              staffType: row.user.staffType,
              schedules: row.user.workSchedules,
              managedHolidayKeys: staffHolidayKeys,
              todayKey,
              confirmedAnnualDateSet: confirmedByUser.get(row.userId),
              changeCount: row.changeCount ?? 0,
              pendingChangeQuarter: row.pendingChangeQuarter ?? null,
              pendingChangeStatus: row.pendingChangeStatus ?? null,
            })
          : [];
      return {
        ...serialized,
        quarters,
      };
    });

    return {
      ...windowInfo,
      teamCount: teamIds.length,
      holidays,
      holidayNames,
      holidayKinds,
      items,
    };
  }

  private async notifyTeamLeadOfAnnualUpdate(
    employeeUserId: string,
    payload: {
      type: NotificationType;
      title: string;
      message: string;
    },
  ) {
    if (!this.prisma.user?.findUnique) return;
    const emp = await this.prisma.user.findUnique({
      where: { id: employeeUserId },
      select: {
        id: true,
        supervisorId: true,
        supervisor: { select: { id: true, status: true } },
        departmentId: true,
        role: true,
      },
    });
    if (!emp) return;
    const recipients = new Set<string>();
    if (
      emp.supervisorId &&
      emp.supervisorId !== emp.id &&
      (!emp.supervisor ||
        !INACTIVE_EMPLOYMENT_STATUSES.includes(emp.supervisor.status))
    ) {
      recipients.add(emp.supervisorId);
    }
    if (emp.role !== Role.HOD && emp.role !== Role.COO && emp.departmentId) {
      const hodId = await findActiveDepartmentHodId(
        this.prisma,
        emp.departmentId,
        emp.id,
      );
      if (hodId) recipients.add(hodId);
    }
    if (
      recipients.size === 0 &&
      emp.role !== Role.COO &&
      typeof this.prisma.user?.findFirst === 'function'
    ) {
      const coo = await this.prisma.user.findFirst({
        where: {
          role: Role.COO,
          status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
          isSystemAdmin: false,
          id: { not: emp.id },
        },
        select: { id: true },
      });
      if (coo) recipients.add(coo.id);
    }
    if (recipients.size === 0) return;
    await this.notifications.safeCreateMany(
      [...recipients].map((userId) => ({
        userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
      })),
      { skipEntityCheck: true, context: 'annual-leave.notifyTeamLead' },
    );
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

    const approveData = {
      status: AnnualLeaveSubmissionStatus.APPROVED,
      reviewedById: actor.id,
      reviewedAt: new Date(),
      rejectionReason: null,
    };
    let updated;
    if (typeof this.prisma.annualLeaveSubmission.updateMany === 'function') {
      const claimed = await this.prisma.annualLeaveSubmission.updateMany({
        where: { id, status: AnnualLeaveSubmissionStatus.PENDING },
        data: approveData,
      });
      if (claimed.count === 0) {
        throw new BadRequestException('Only pending submissions can be approved');
      }
      updated = await this.prisma.annualLeaveSubmission.findUniqueOrThrow({
        where: { id },
        include: submissionInclude,
      });
    } else {
      updated = await this.prisma.annualLeaveSubmission.update({
        where: { id },
        data: approveData,
        include: submissionInclude,
      });
    }

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_SUBMISSION_APPROVED,
      title: `${row.targetYear} Annual Leave Approved`,
      message: `HR approved your ${row.targetYear} annual leave plan (${row.totalDays} day${row.totalDays === 1 ? '' : 's'}).`,
    });

    const empName = updated.user
      ? formatPersonName(updated.user)
      : 'A team member';
    await this.notifyTeamLeadOfAnnualUpdate(row.userId, {
      type: NotificationType.ANNUAL_LEAVE_SUBMISSION_APPROVED,
      title: `Team ${row.targetYear} Annual Leave Approved by HR`,
      message: `HR approved ${empName}'s ${row.targetYear} annual leave plan (${row.totalDays} day${row.totalDays === 1 ? '' : 's'}).`,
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
    const rejectData = {
      status: AnnualLeaveSubmissionStatus.REJECTED,
      reviewedById: actor.id,
      reviewedAt: new Date(),
      rejectionReason: reason,
    };
    let updated;
    if (typeof this.prisma.annualLeaveSubmission.updateMany === 'function') {
      const claimed = await this.prisma.annualLeaveSubmission.updateMany({
        where: { id, status: AnnualLeaveSubmissionStatus.PENDING },
        data: rejectData,
      });
      if (claimed.count === 0) {
        throw new BadRequestException('Only pending submissions can be rejected');
      }
      updated = await this.prisma.annualLeaveSubmission.findUniqueOrThrow({
        where: { id },
        include: submissionInclude,
      });
    } else {
      updated = await this.prisma.annualLeaveSubmission.update({
        where: { id },
        data: rejectData,
        include: submissionInclude,
      });
    }

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_SUBMISSION_REJECTED,
      title: `${row.targetYear} Annual Leave Rejected`,
      message: `HR rejected your ${row.targetYear} annual leave plan: "${reason}". You can update and resubmit.`,
    });

    return this.serializeSubmission(updated);
  }

  async requestQuarterChange(id: string, dto: RequestAnnualLeaveChangeDto) {
    const submission = await this.prisma.annualLeaveSubmission.findUnique({
      where: { id },
      include: {
        window: true,
        user: {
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
        },
      },
    });
    if (!submission) {
      throw new NotFoundException('Annual leave submission not found');
    }
    if (submission.userId !== dto.userId) {
      throw new ForbiddenException(
        'You can only request changes for your own annual leave plan',
      );
    }
    if (
      submission.user.isSystemAdmin ||
      (submission.user.status &&
        INACTIVE_EMPLOYMENT_STATUSES.includes(submission.user.status))
    ) {
      throw new ForbiddenException(
        'Inactive or system accounts cannot request annual leave changes',
      );
    }
    if (submission.status !== AnnualLeaveSubmissionStatus.APPROVED) {
      throw new BadRequestException(
        'Quarter change requests are only available for HR-approved annual leave plans',
      );
    }
    if ((submission.changeCount ?? 0) >= 1) {
      throw new BadRequestException(
        `You have already used your 1 annual leave change attempt for ${submission.targetYear}`,
      );
    }
    if (
      submission.pendingChangeStatus === AnnualLeaveSubmissionStatus.PENDING
    ) {
      throw new BadRequestException(
        'You already have an annual leave change request pending HR approval',
      );
    }

    const today = todayInColombo();
    const todayKey = utcDateKey(today);
    const [managed, confirmedSet] = await Promise.all([
      this.loadManagedHolidaysForYear(
        submission.targetYear,
        submission.user.staffType,
      ),
      this.loadConfirmedAnnualDateSet(submission.userId, submission.targetYear),
    ]);

    const quarters = computeAnnualLeaveQuarters({
      targetYear: submission.targetYear,
      dates: submission.dates,
      staffType: submission.user.staffType,
      schedules: submission.user.workSchedules,
      managedHolidayKeys: managed.keys,
      todayKey,
      confirmedAnnualDateSet: confirmedSet,
      changeCount: submission.changeCount ?? 0,
      pendingChangeQuarter: submission.pendingChangeQuarter ?? null,
      pendingChangeStatus: submission.pendingChangeStatus ?? null,
    });

    const targetQuarter = quarters.find(
      (q) => q.quarterIndex === dto.quarterIndex,
    );
    if (!targetQuarter) {
      throw new BadRequestException(
        `Quarter ${dto.quarterIndex} was not found in your ${submission.targetYear} annual leave plan`,
      );
    }
    if (!targetQuarter.canRequestChange) {
      throw new BadRequestException(
        `${targetQuarter.label} cannot be changed because it is already confirmed, completed, or started`,
      );
    }

    const lastDays = await activeResignationLastDays(this.prisma, [
      submission.userId,
    ]);
    const lastDay = lastDays.get(submission.userId);
    if (lastDay) {
      const pastDate = dto.newDates.find((d) => d > lastDay);
      if (pastDate) {
        throw new BadRequestException(
          `Replacement dates cannot extend past your last working day (${lastDay}).`,
        );
      }
    }

    const entitledDays = submission.user.joinedAt
      ? annualEntitlement(submission.user.joinedAt, submission.targetYear)
      : submission.entitledDays;
    const minAllowedMonth =
      today.getUTCFullYear() === submission.targetYear
        ? today.getUTCMonth() + 1
        : 1;

    const check = validateQuarterChangeDates({
      targetYear: submission.targetYear,
      oldQuarterDates: targetQuarter.dates,
      allApprovedDates: submission.dates,
      newDates: dto.newDates,
      entitledDays,
      staffType: submission.user.staffType,
      schedules: submission.user.workSchedules,
      managedHolidayKeys: managed.keys,
      blockedMonths: submission.window?.blockedMonths ?? [],
      blockedDates: submission.window?.blockedDates ?? [],
      todayKey,
      minAllowedMonth,
    });
    if (!check.ok) {
      throw new BadRequestException(check.error);
    }

    if (typeof this.prisma.annualLeaveSubmission?.updateMany === 'function') {
      const claimed = await this.prisma.annualLeaveSubmission.updateMany({
        where: {
          id,
          status: AnnualLeaveSubmissionStatus.APPROVED,
          changeCount: { lt: 1 },
          OR: [
            { pendingChangeStatus: null },
            { pendingChangeStatus: AnnualLeaveSubmissionStatus.REJECTED },
          ],
        },
        data: {
          pendingChangeQuarter: dto.quarterIndex,
          pendingChangeOldDates: targetQuarter.dates,
          pendingChangeNewDates: check.newDates,
          pendingChangeNote: dto.note?.trim() || null,
          pendingChangeStatus: AnnualLeaveSubmissionStatus.PENDING,
          pendingChangeRejectNote: null,
          pendingChangeRequestedAt: new Date(),
          pendingChangeReviewedAt: null,
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException(
          'A change request is already pending or your 1-time change attempt has already been used',
        );
      }
    } else {
      await this.prisma.annualLeaveSubmission.update({
        where: { id },
        data: {
          pendingChangeQuarter: dto.quarterIndex,
          pendingChangeOldDates: targetQuarter.dates,
          pendingChangeNewDates: check.newDates,
          pendingChangeNote: dto.note?.trim() || null,
          pendingChangeStatus: AnnualLeaveSubmissionStatus.PENDING,
          pendingChangeRejectNote: null,
          pendingChangeRequestedAt: new Date(),
          pendingChangeReviewedAt: null,
        },
      });
    }
    const updated = await this.prisma.annualLeaveSubmission.findUniqueOrThrow({
      where: { id },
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
      const staffName = formatPersonName(submission.user);
      await this.notifications.safeCreateMany(
        hrAdmins
          .filter((hr) => hr.id !== submission.userId)
          .map((hr) => ({
            userId: hr.id,
            type: NotificationType.ANNUAL_LEAVE_CHANGE_REQUESTED,
            title: `${submission.targetYear} Annual Leave Change Requested`,
            message: `${staffName} requested a 1-time change for ${targetQuarter.label} (${targetQuarter.dates.length} → ${check.newDates.length} days).`,
          })),
        { skipEntityCheck: true, context: 'annual-leave.requestChange' },
      );
    }

    return this.serializeSubmission(updated);
  }

  async approveQuarterChange(id: string, dto: ReviewAnnualLeaveSubmissionDto) {
    const actor = await this.requireHr(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.annualLeaveSubmission.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Annual leave submission not found');
    }
    if (row.pendingChangeStatus !== AnnualLeaveSubmissionStatus.PENDING) {
      throw new BadRequestException(
        'No pending annual leave change request found on this submission',
      );
    }
    if ((row.changeCount ?? 0) >= 1) {
      throw new BadRequestException(
        `This employee has already used their 1-time annual leave change for ${row.targetYear}`,
      );
    }

    // Re-check that no LeaveRequest was submitted for the old dates while change was pending
    const confirmedSet = await this.loadConfirmedAnnualDateSet(
      row.userId,
      row.targetYear,
    );
    const conflictingOld = (row.pendingChangeOldDates ?? []).find((d) =>
      confirmedSet.has(d),
    );
    if (conflictingOld) {
      throw new BadRequestException(
        `Cannot approve change because an annual leave request already exists for ${conflictingOld}`,
      );
    }

    const oldSet = new Set(row.pendingChangeOldDates ?? []);
    const remainingDates = row.dates.filter((d) => !oldSet.has(d));
    const combinedDates = [
      ...new Set([...remainingDates, ...(row.pendingChangeNewDates ?? [])]),
    ].sort();

    // Prune reminder keys for removed dates so reminders fire cleanly for the new schedule
    const combinedSet = new Set(combinedDates);
    const prunedReminderKeys = (row.notifiedReminderKeys ?? []).filter(
      (key) => {
        const datePart = key.slice(-10);
        return combinedSet.has(datePart);
      },
    );

    if (typeof this.prisma.annualLeaveSubmission?.updateMany === 'function') {
      const claimed = await this.prisma.annualLeaveSubmission.updateMany({
        where: {
          id,
          pendingChangeStatus: AnnualLeaveSubmissionStatus.PENDING,
          changeCount: { lt: 1 },
        },
        data: {
          dates: combinedDates,
          totalDays: combinedDates.length,
          changeCount: { increment: 1 },
          pendingChangeStatus: AnnualLeaveSubmissionStatus.APPROVED,
          pendingChangeRejectNote: null,
          pendingChangeReviewedAt: new Date(),
          notifiedReminderKeys: prunedReminderKeys,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException(
          'This quarter change request has already been reviewed',
        );
      }
    } else {
      await this.prisma.annualLeaveSubmission.update({
        where: { id },
        data: {
          dates: combinedDates,
          totalDays: combinedDates.length,
          changeCount: { increment: 1 },
          pendingChangeStatus: AnnualLeaveSubmissionStatus.APPROVED,
          pendingChangeRejectNote: null,
          pendingChangeReviewedAt: new Date(),
          notifiedReminderKeys: prunedReminderKeys,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
    }

    const updated = await this.prisma.annualLeaveSubmission.findUniqueOrThrow({
      where: { id },
      include: submissionInclude,
    });

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_CHANGE_APPROVED,
      title: `${row.targetYear} Annual Leave Change Approved`,
      message: `HR approved your Quarter ${row.pendingChangeQuarter ?? ''} annual leave change. Your Overview calendar and attendance schedule now show the updated dates.`,
    });

    const empName = updated.user
      ? formatPersonName(updated.user)
      : 'A team member';
    await this.notifyTeamLeadOfAnnualUpdate(row.userId, {
      type: NotificationType.ANNUAL_LEAVE_CHANGE_APPROVED,
      title: `Team ${row.targetYear} Annual Leave Updated by HR`,
      message: `HR approved ${empName}'s 1-time Quarter ${row.pendingChangeQuarter ?? ''} annual leave change. View updated dates in Leave Approvals.`,
    });

    return this.serializeSubmission(updated);
  }

  async rejectQuarterChange(id: string, dto: RejectAnnualLeaveSubmissionDto) {
    await this.requireHr(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.annualLeaveSubmission.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Annual leave submission not found');
    }
    if (row.pendingChangeStatus !== AnnualLeaveSubmissionStatus.PENDING) {
      throw new BadRequestException(
        'No pending annual leave change request found on this submission',
      );
    }

    const reason = dto.rejectionReason.trim();
    const updated = await this.prisma.annualLeaveSubmission.update({
      where: { id },
      data: {
        pendingChangeStatus: AnnualLeaveSubmissionStatus.REJECTED,
        pendingChangeRejectNote: reason,
        pendingChangeReviewedAt: new Date(),
      },
      include: submissionInclude,
    });

    await this.notifications.create({
      userId: row.userId,
      type: NotificationType.ANNUAL_LEAVE_CHANGE_REJECTED,
      title: `${row.targetYear} Annual Leave Change Rejected`,
      message: `HR rejected your Quarter ${row.pendingChangeQuarter ?? ''} annual leave change request: "${reason}". Your original approved dates remain active.`,
    });

    return this.serializeSubmission(updated);
  }

  private serializeSubmission(
    row: Prisma.AnnualLeaveSubmissionGetPayload<{
      include: typeof submissionInclude;
    }>,
  ) {
    const entitlementBasis = row.user?.joinedAt
      ? describeAnnualEntitlement(row.user.joinedAt, row.targetYear)
      : null;
    const changeCount = row.changeCount ?? 0;
    return {
      id: row.id,
      windowId: row.windowId,
      userId: row.userId,
      targetYear: row.targetYear,
      dates: row.dates,
      totalDays: row.totalDays,
      entitledDays: row.entitledDays,
      entitlementBasis,
      status: row.status,
      note: row.note,
      rejectionReason: row.rejectionReason,
      changeCount,
      remainingChanges: Math.max(0, 1 - changeCount),
      pendingChange: row.pendingChangeStatus
        ? {
            quarterIndex: row.pendingChangeQuarter ?? 1,
            oldDates: row.pendingChangeOldDates ?? [],
            newDates: row.pendingChangeNewDates ?? [],
            note: row.pendingChangeNote ?? null,
            status: row.pendingChangeStatus,
            rejectionReason: row.pendingChangeRejectNote ?? null,
            requestedAt: row.pendingChangeRequestedAt?.toISOString() ?? null,
            reviewedAt: row.pendingChangeReviewedAt?.toISOString() ?? null,
          }
        : null,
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
            joinedAt: row.user.joinedAt?.toISOString() ?? null,
            staffType: row.user.staffType,
            workSchedules: row.user.workSchedules,
            department: row.user.department,
          }
        : undefined,
    };
  }
}
