import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceConcernKind,
  AttendanceStatus,
  LeaveStatus,
  LeaveType,
  ManagedHolidayType,
  NotificationType,
  OffDayWorkStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { INACTIVE_EMPLOYMENT_STATUSES } from '../common/exit-cleanup';
import { holidayAudiencesForStaffType } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { isStatutoryHoliday } from '../hr/holidays';
import { isWeeklyHoliday } from '../hr/work-schedule.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  colomboDayOfWeek,
  type ComputedAttendanceRecord,
} from './attendance-calculator';
import type { SubmitAttendanceNoteDto } from './dto/attendance-concern.dto';
import type { RaiseAttendanceConcernDto } from './dto/attendance-concern.dto';
import type {
  CreateOffDayWorkDto,
  DecideOffDayWorkDto,
} from './dto/off-day-work.dto';

const INTERMEDIATE_LIMIT = 20;
function isAttendanceAdmin(actor: { role: Role; isSystemAdmin: boolean }) {
  return (
    actor.isSystemAdmin && (actor.role === Role.HR || actor.role === Role.DI)
  );
}

export type AttendanceConcernDto = {
  id: string;
  kind: AttendanceConcernKind;
  hrNote: string | null;
  askedAt: string;
  askedByName?: string | null;
  employeeNote: string | null;
  submittedAt: string | null;
  employeeName?: string | null;
  reportingManagerName?: string | null;
};

export type AttendanceRowMeta = {
  concerns: AttendanceConcernDto[];
  needsOffDayReason: boolean;
  needsIntermediateReason: boolean;
  needsLateReason: boolean;
  needsLeavePunchReason: boolean;
  needsAbsentReason: boolean;
  reportingManagerName: string | null;
};

@Injectable()
export class AttendanceNotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  dateOnly(date: string) {
    return new Date(`${date}T00:00:00.000Z`);
  }

  dateKey(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  async approvedOffDayKeys(userIds: string[], from: Date, to: Date) {
    if (userIds.length === 0) return new Set<string>();
    const rows = await this.prisma.offDayWorkRequest.findMany({
      where: {
        userId: { in: userIds },
        status: OffDayWorkStatus.APPROVED,
        date: { gte: from, lte: to },
      },
      select: { userId: true, date: true },
    });
    return new Set(
      rows.map((row) => `${row.userId}|${this.dateKey(row.date)}`),
    );
  }

  async attachMeta<T extends ComputedAttendanceRecord>(
    records: T[],
  ): Promise<Array<T & AttendanceRowMeta>> {
    if (records.length === 0) return [];
    const userIds = [...new Set(records.map((row) => row.userId))];
    const dates = records.map((row) => this.dateKey(row.date));
    const from = this.dateOnly(
      dates.reduce((min, key) => (key < min ? key : min)),
    );
    const to = this.dateOnly(
      dates.reduce((max, key) => (key > max ? key : max)),
    );
    const [concerns, subjects, cooUser] = await Promise.all([
      this.prisma.attendanceConcern.findMany({
        where: {
          userId: { in: userIds },
          date: { gte: from, lte: to },
        },
        include: {
          askedBy: {
            select: { firstName: true, lastName: true, fullName: true },
          },
          user: {
            select: { firstName: true, lastName: true, fullName: true },
          },
        },
        orderBy: { askedAt: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          role: true,
          departmentId: true,
          supervisor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              fullName: true,
              role: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.user.findFirst({
        where: {
          role: Role.COO,
          status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
          isSystemAdmin: false,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fullName: true,
        },
      }),
    ]);

    const deptIds = [
      ...new Set(
        subjects
          .map((s) => s.departmentId)
          .filter((d): d is string => Boolean(d)),
      ),
    ];
    const hodUsers = deptIds.length
      ? await this.prisma.user.findMany({
          where: {
            departmentId: { in: deptIds },
            role: { in: [Role.HOD, Role.DEPUTY_HOD] },
            status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
            isSystemAdmin: false,
          },
          select: {
            id: true,
            departmentId: true,
            role: true,
            firstName: true,
            lastName: true,
            fullName: true,
          },
        })
      : [];

    const hodByDept = new Map<string, (typeof hodUsers)[number]>();
    for (const h of hodUsers) {
      if (!h.departmentId) continue;
      const existing = hodByDept.get(h.departmentId);
      if (!existing || (existing.role !== Role.HOD && h.role === Role.HOD)) {
        hodByDept.set(h.departmentId, h);
      }
    }

    const managerNameByUser = new Map<string, string | null>();
    for (const subj of subjects) {
      const seenIds = new Set<string>();
      const names: string[] = [];
      if (
        subj.supervisor &&
        subj.supervisor.id !== subj.id &&
        !INACTIVE_EMPLOYMENT_STATUSES.includes(subj.supervisor.status)
      ) {
        seenIds.add(subj.supervisor.id);
        const supName = formatPersonName(subj.supervisor);
        names.push(
          subj.supervisor.role === Role.HOD
            ? `${supName} (HOD)`
            : subj.supervisor.role === Role.DEPUTY_HOD
              ? `${supName} (Deputy HOD)`
              : subj.supervisor.role === Role.COO
                ? `${supName} (COO)`
                : supName,
        );
      }
      if (
        subj.role !== Role.HOD &&
        subj.role !== Role.COO &&
        subj.departmentId
      ) {
        const deptHod = hodByDept.get(subj.departmentId);
        if (deptHod && deptHod.id !== subj.id && !seenIds.has(deptHod.id)) {
          seenIds.add(deptHod.id);
          const roleTag = deptHod.role === Role.HOD ? 'HOD' : 'Deputy HOD';
          names.push(`${formatPersonName(deptHod)} (${roleTag})`);
        }
      }
      if (names.length === 0 && cooUser && cooUser.id !== subj.id) {
        names.push(`${formatPersonName(cooUser)} (COO)`);
      }
      managerNameByUser.set(
        subj.id,
        names.length > 0 ? names.join(' · ') : null,
      );
    }

    const byKey = new Map<string, AttendanceConcernDto[]>();
    for (const row of concerns) {
      const key = `${row.userId}|${this.dateKey(row.date)}`;
      const list = byKey.get(key) ?? [];
      list.push({
        id: row.id,
        kind: row.kind,
        hrNote: row.hrNote,
        askedAt: row.askedAt.toISOString(),
        askedByName: row.askedBy ? formatPersonName(row.askedBy) : null,
        employeeNote: row.employeeNote,
        submittedAt: row.submittedAt?.toISOString() ?? null,
        employeeName: row.user ? formatPersonName(row.user) : null,
        reportingManagerName: managerNameByUser.get(row.userId) ?? null,
      });
      byKey.set(key, list);
    }
    return records.map((row) => {
      const dateKey = this.dateKey(row.date);
      const concernsForRow = byKey.get(`${row.userId}|${dateKey}`) ?? [];
      const intermediate = row.intermediateMinutes ?? row.breakMinutes ?? 0;
      return {
        ...row,
        concerns: concernsForRow,
        needsOffDayReason: Boolean(row.isOffDayPunch),
        needsIntermediateReason: intermediate > INTERMEDIATE_LIMIT,
        needsLateReason: (row.lateMinutes ?? 0) > 0,
        needsLeavePunchReason: Boolean(row.isLeavePunch),
        needsAbsentReason: row.status === AttendanceStatus.ABSENT,
        reportingManagerName: managerNameByUser.get(row.userId) ?? null,
      };
    });
  }

  async todayFlags(userId: string, dateKey: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        staffType: true,
        workSchedules: {
          select: { dayOfWeek: true, isWorking: true },
        },
      },
    });
    const date = this.dateOnly(dateKey);
    const audiences = holidayAudiencesForStaffType(user?.staffType);
    const [holiday, request] = await Promise.all([
      this.prisma.managedHoliday.findFirst({
        where: {
          date,
          type: { not: ManagedHolidayType.EVENT },
          audience: { in: audiences },
        },
        select: { id: true },
      }),
      this.prisma.offDayWorkRequest.findUnique({
        where: { userId_date: { userId, date } },
        select: { id: true, status: true, reason: true },
      }),
    ]);
    const dow = colomboDayOfWeek(dateKey);
    const schedule = user?.workSchedules.find((row) => row.dayOfWeek === dow);
    const weeklyOff = schedule
      ? !schedule.isWorking
      : user?.staffType
        ? isWeeklyHoliday(user.staffType, dow)
        : dow >= 6;
    const isOffDay =
      weeklyOff || Boolean(holiday) || Boolean(isStatutoryHoliday(date));
    return {
      isOffDay,
      offDayWorkApproved: request?.status === OffDayWorkStatus.APPROVED,
      offDayWork: request
        ? { id: request.id, status: request.status, reason: request.reason }
        : null,
    };
  }

  async createOffDayWork(dto: CreateOffDayWorkDto) {
    const actor = await this.requireActor(dto.actorUserId, dto.actorRole);
    if (actor.isSystemAdmin) {
      throw new ForbiddenException(
        'System accounts cannot apply for off-day work',
      );
    }
    const userStatus = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { status: true },
    });
    if (
      userStatus &&
      INACTIVE_EMPLOYMENT_STATUSES.includes(userStatus.status)
    ) {
      throw new ForbiddenException(
        'Inactive accounts cannot apply for off-day work',
      );
    }
    const date = this.dateOnly(dto.date);
    const leaveConflict = await this.prisma.leaveRequest.findFirst({
      where: {
        userId: actor.id,
        status: LeaveStatus.APPROVED,
        isHalfDay: false,
        shortLeaveDuration: null,
        startDate: { lte: date },
        endDate: { gte: date },
      },
      select: { id: true },
    });
    if (leaveConflict) {
      throw new BadRequestException(
        'You have an approved full-day leave on that date',
      );
    }
    const flags = await this.todayFlags(actor.id, dto.date);
    if (!flags.isOffDay) {
      throw new BadRequestException('That date is a working day for you');
    }
    const existing = await this.prisma.offDayWorkRequest.findUnique({
      where: { userId_date: { userId: actor.id, date } },
    });
    if (existing?.status === OffDayWorkStatus.PENDING) {
      throw new BadRequestException(
        'An off-day work request is already pending',
      );
    }
    if (existing?.status === OffDayWorkStatus.APPROVED) {
      throw new BadRequestException(
        'Off-day work is already approved for that date',
      );
    }
    let row;
    try {
      row = existing
        ? await this.prisma.offDayWorkRequest.update({
            where: { id: existing.id },
            data: {
              reason: dto.reason.trim(),
              status: OffDayWorkStatus.PENDING,
              decidedById: null,
              decidedAt: null,
              decisionNote: null,
            },
          })
        : await this.prisma.offDayWorkRequest.create({
            data: {
              userId: actor.id,
              date,
              reason: dto.reason.trim(),
            },
          });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An off-day work request already exists for that date',
        );
      }
      throw error;
    }
    await this.notifyOffDaySubmit(actor.id, dto.date);
    return this.serializeOffDay(row);
  }

  async listOffDayWork(actorUserId: string, actorRole: Role, userId?: string) {
    const actor = await this.requireActor(actorUserId, actorRole);
    const staffViewer = isAttendanceAdmin(actor);
    const where: Prisma.OffDayWorkRequestWhereInput = staffViewer
      ? userId
        ? { userId }
        : {}
      : {
          OR: [{ userId: actor.id }, { user: { supervisorId: actor.id } }],
        };
    const rows = await this.prisma.offDayWorkRequest.findMany({
      where,
      orderBy: [{ status: 'asc' }, { date: 'desc' }],
      take: 80,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
            employeeId: true,
          },
        },
      },
    });
    return rows.map((row) => ({
      ...this.serializeOffDay(row),
      user: row.user,
    }));
  }

  async decideOffDayWork(
    id: string,
    dto: DecideOffDayWorkDto,
    status: 'APPROVED' | 'REJECTED',
  ) {
    const actor = await this.requireActor(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.offDayWorkRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            supervisorId: true,
            departmentId: true,
            fullName: true,
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Off-day work request not found');
    if (row.status !== OffDayWorkStatus.PENDING) {
      throw new BadRequestException('This request is already decided');
    }
    const fallbackHodId =
      !row.user.supervisorId && row.user.departmentId
        ? await findActiveDepartmentHodId(
            this.prisma,
            row.user.departmentId,
            row.user.id,
          )
        : null;
    const canDecide =
      isAttendanceAdmin(actor) ||
      row.user.supervisorId === actor.id ||
      (fallbackHodId !== null && fallbackHodId === actor.id);
    if (!canDecide) {
      throw new ForbiddenException(
        'Only the supervisor, HR, or DI can decide this request',
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const nextStatus =
        status === 'APPROVED'
          ? OffDayWorkStatus.APPROVED
          : OffDayWorkStatus.REJECTED;
      const claimed = await tx.offDayWorkRequest.updateMany({
        where: { id, status: OffDayWorkStatus.PENDING },
        data: {
          status: nextStatus,
          decidedById: actor.id,
          decidedAt: new Date(),
          decisionNote: dto.decisionNote?.trim() || null,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException('This request has already been decided');
      }
      if (status === 'APPROVED') {
        const year = row.date.getUTCFullYear();
        await tx.compOffBalance.upsert({
          where: { userId_year: { userId: row.userId, year } },
          create: { userId: row.userId, year, earnedDays: 1, usedDays: 0 },
          update: { earnedDays: { increment: 1 } },
        });
        await tx.leaveBalance.upsert({
          where: {
            userId_year_leaveType: {
              userId: row.userId,
              year,
              leaveType: LeaveType.COMP_OFF,
            },
          },
          create: {
            userId: row.userId,
            year,
            leaveType: LeaveType.COMP_OFF,
            entitled: 1,
            used: 0,
          },
          update: { entitled: { increment: 1 } },
        });
      }
      return tx.offDayWorkRequest.findUniqueOrThrow({ where: { id } });
    });
    await this.notifications.safeCreate(
      {
        userId: row.userId,
        type:
          status === 'APPROVED'
            ? NotificationType.OFF_DAY_WORK_APPROVED
            : NotificationType.OFF_DAY_WORK_REJECTED,
        title:
          status === 'APPROVED'
            ? 'Off-day work approved'
            : 'Off-day work rejected',
        message: `Your off-day work request for ${this.dateKey(row.date)} was ${status.toLowerCase()}.`,
      },
      { skipEntityCheck: true, context: 'attendance.decideOffDayWork' },
    );
    return this.serializeOffDay(updated);
  }

  async raiseConcern(dto: RaiseAttendanceConcernDto) {
    const actor = await this.requireActor(dto.actorUserId, dto.actorRole);
    if (!isAttendanceAdmin(actor)) {
      throw new ForbiddenException(
        'Only HR or DI can ask for an attendance reason',
      );
    }
    const subject = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: {
        id: true,
        isSystemAdmin: true,
        supervisorId: true,
        departmentId: true,
        role: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!subject || subject.isSystemAdmin) {
      throw new NotFoundException('Staff member not found');
    }
    const date = this.dateOnly(dto.date);
    if (
      Number.isNaN(date.getTime()) ||
      this.dateKey(date) !== dto.date.slice(0, 10)
    ) {
      throw new BadRequestException(`Invalid calendar date: ${dto.date}`);
    }
    let row;
    try {
      row = await this.prisma.attendanceConcern.create({
        data: {
          userId: dto.userId,
          date,
          kind: dto.kind,
          hrNote: dto.hrNote?.trim() || null,
          askedById: actor.id,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'A reason was already requested for this row',
        );
      }
      throw error;
    }
    const label = this.concernLabel(dto.kind);
    const staffName = formatPersonName(subject);
    const hierarchyNames = await this.notifySupervisorsOfConcern(subject, {
      title: 'HR requested an attendance explanation (Reporting Hierarchy)',
      message: `HR requested an explanation from ${staffName} via your reporting hierarchy regarding ${label} on ${dto.date}.${dto.hrNote?.trim() ? ` HR note: "${dto.hrNote.trim()}"` : ''}`,
    });
    const viaSuffix =
      hierarchyNames.length > 0
        ? ` (routed via ${hierarchyNames.join(' / ')})`
        : '';
    await this.notifications.create({
      userId: dto.userId,
      type: NotificationType.ATTENDANCE_CONCERN_RAISED,
      title: 'Attendance explanation requested',
      message: `HR requested an explanation regarding ${label} on ${dto.date}${viaSuffix}.`,
    });

    return {
      id: row.id,
      kind: row.kind,
      hrNote: row.hrNote,
      askedAt: row.askedAt.toISOString(),
      employeeNote: row.employeeNote,
      submittedAt: null,
      reportingManagerName:
        hierarchyNames.length > 0 ? hierarchyNames.join(' · ') : null,
    };
  }

  async submitNote(id: string, dto: SubmitAttendanceNoteDto) {
    const actor = await this.requireActor(dto.actorUserId, dto.actorRole);
    const row = await this.prisma.attendanceConcern.findUnique({
      where: { id },
    });
    if (!row) throw new NotFoundException('Attendance concern not found');
    if (row.userId !== actor.id) {
      throw new ForbiddenException(
        'You can only add a note to your own attendance row',
      );
    }
    const claimed = await this.prisma.attendanceConcern.updateMany({
      where: { id, submittedAt: null, employeeNote: null },
      data: {
        employeeNote: dto.employeeNote.trim(),
        submittedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      throw new BadRequestException(
        'This note is already submitted and cannot be edited',
      );
    }
    const updated = await this.prisma.attendanceConcern.findUniqueOrThrow({
      where: { id },
    });
    const subject = await this.prisma.user.findUnique({
      where: { id: row.userId },
      select: {
        id: true,
        supervisorId: true,
        departmentId: true,
        role: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    const staffName = subject ? formatPersonName(subject) : 'A staff member';
    const dateKey = this.dateKey(row.date);
    await this.notifications.create({
      userId: row.askedById,
      type: NotificationType.ATTENDANCE_NOTE_SUBMITTED,
      title: 'Attendance note submitted',
      message: `${staffName} submitted the attendance note for ${dateKey}.`,
    });
    if (subject) {
      await this.notifySupervisorsOfConcern(subject, {
        type: NotificationType.ATTENDANCE_NOTE_SUBMITTED,
        title: 'Staff attendance note submitted',
        message: `${staffName} submitted the attendance note HR asked for on ${dateKey}.`,
      });
    }
    return {
      id: updated.id,
      kind: updated.kind,
      hrNote: updated.hrNote,
      askedAt: updated.askedAt.toISOString(),
      employeeNote: updated.employeeNote,
      submittedAt: updated.submittedAt?.toISOString() ?? null,
    };
  }

  private serializeOffDay(row: {
    id: string;
    userId: string;
    date: Date;
    reason: string;
    status: OffDayWorkStatus;
    decisionNote: string | null;
    decidedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      userId: row.userId,
      date: this.dateKey(row.date),
      reason: row.reason,
      status: row.status,
      decisionNote: row.decisionNote,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async requireActor(actorUserId: string, actorRole: Role) {
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        role: true,
        status: true,
        isSystemAdmin: true,
        supervisorId: true,
      },
    });
    if (
      !user ||
      user.role !== actorRole ||
      INACTIVE_EMPLOYMENT_STATUSES.includes(user.status)
    ) {
      throw new ForbiddenException('Actor does not match this dashboard');
    }
    return user;
  }

  private concernLabel(kind: AttendanceConcernKind) {
    if (kind === AttendanceConcernKind.OFF_DAY_PUNCH) {
      return 'off-day attendance without an approved request';
    }
    if (kind === AttendanceConcernKind.LATE_ARRIVAL) {
      return 'late arrival / delay after scheduled or adjusted reporting time';
    }
    if (kind === AttendanceConcernKind.LEAVE_PUNCH) {
      return 'reporting to work during applied or approved leave';
    }
    if (kind === AttendanceConcernKind.ABSENT) {
      return 'absence without approved leave';
    }
    return 'intermediate out time over 20 minutes';
  }

  private async notifySupervisorsOfConcern(
    subject: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
      role: Role;
    },
    notice: { title: string; message: string; type?: NotificationType },
  ): Promise<string[]> {
    const recipients = new Set<string>();
    if (subject.supervisorId && subject.supervisorId !== subject.id) {
      recipients.add(subject.supervisorId);
    }
    if (subject.role !== Role.HOD && subject.role !== Role.COO) {
      const hodId = await findActiveDepartmentHodId(
        this.prisma,
        subject.departmentId,
        subject.id,
      );
      if (hodId) {
        recipients.add(hodId);
      } else if (subject.departmentId) {
        const deputy = await this.prisma.user.findFirst({
          where: {
            departmentId: subject.departmentId,
            role: Role.DEPUTY_HOD,
            status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
            isSystemAdmin: false,
            id: { not: subject.id },
          },
          select: { id: true },
        });
        if (deputy) recipients.add(deputy.id);
      }
    }
    // Fallback to active COO when neither direct supervisor nor department HOD is assigned
    if (recipients.size === 0 && subject.role !== Role.COO) {
      const coo = await this.prisma.user.findFirst({
        where: {
          role: Role.COO,
          status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
          isSystemAdmin: false,
          id: { not: subject.id },
        },
        select: { id: true },
      });
      if (coo) recipients.add(coo.id);
    }
    if (recipients.size === 0) return [];

    const recipientUsers = await this.prisma.user.findMany({
      where: {
        id: { in: [...recipients] },
        status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        fullName: true,
        role: true,
      },
    });
    const activeIds = recipientUsers.map((u) => u.id);
    if (activeIds.length > 0) {
      await this.notifications.createMany(
        activeIds.map((userId) => ({
          userId,
          type: notice.type ?? NotificationType.ATTENDANCE_CONCERN_RAISED,
          title: notice.title,
          message: notice.message,
        })),
      );
    }
    return recipientUsers.map((u) => {
      const name = formatPersonName(u);
      return u.role === Role.HOD || u.role === Role.COO
        ? `${name} (${u.role})`
        : name;
    });
  }

  private async notifyOffDaySubmit(userId: string, date: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        supervisorId: true,
        departmentId: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    const name =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
      user?.fullName ||
      'A staff member';
    const recipients = new Set<string>();
    if (user?.supervisorId) {
      recipients.add(user.supervisorId);
    } else if (user?.departmentId) {
      const hodId = await findActiveDepartmentHodId(
        this.prisma,
        user.departmentId,
        userId,
      );
      if (hodId) recipients.add(hodId);
    }
    const reviewers = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.HR, Role.DI] },
        status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
      },
      select: { id: true },
    });
    for (const reviewer of reviewers) recipients.add(reviewer.id);
    recipients.delete(userId);
    if (recipients.size > 0) {
      await this.notifications.safeCreateMany(
        [...recipients].map((id) => ({
          userId: id,
          type: NotificationType.OFF_DAY_WORK_SUBMITTED,
          title: 'Off-day work request',
          message: `${name} asked to work on ${date}.`,
        })),
        { skipEntityCheck: true, context: 'attendance.notifyOffDaySubmit' },
      );
    }
  }
}
