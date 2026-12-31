import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetCondition,
  AssetMovementType,
  AssetStatus,
  BookingReasonType,
  BookingStatus,
  BookingType,
  CampusCalendarEventKind,
  EmploymentStatus,
  HandoverStageStatus,
  LeaveStatus,
  ManagedHolidayType,
  NotificationType,
  Prisma,
  ResignationStatus,
  Role,
  StaffRequestStatus,
  StaffRequestType,
  StaffType,
} from '@prisma/client';
import { DEFAULT_CLASSROOM_LEAD_TIME_HOURS } from '../bookings/facility-catalog';
import { cleanupExitedUsers } from '../common/exit-cleanup';
import { invalidateActorGuardCache } from '../common/guards/internal-access.guard';
import { holidayAudiencesForStaffType } from '../common/holiday-audience';
import { formatPersonName, personNameSelect } from '../common/person-name';
import { assertUpload, withDocumentDataUrlMime } from '../files/file-policy';
import { HolidaysService } from '../holidays/holidays.service';
import { isStatutoryHoliday } from '../hr/holidays';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import {
  ConfirmAssetHandoverDto,
  HandoverActionDto,
} from './dto/handover-action.dto';
import { CreateHrMeetingDto } from './dto/create-hr-meeting.dto';
import { CreateResignationDto } from './dto/create-resignation.dto';
import { CreateStaffRequestDto } from './dto/create-staff-request.dto';
import { UploadStaffRequestDocumentDto } from './dto/upload-staff-request-document.dto';
import { WithdrawResignationDto } from './dto/withdraw-resignation.dto';
import {
  BOARDROOM_NAME,
  HR_ADMIN_EMAIL,
  HR_MANAGER_EMAIL,
  INACTIVE_STATUSES,
  MEETING_DURATION_MINUTES,
  WITHDRAWAL_WORKING_DAYS,
  addWorkingDays,
  colomboDateKey,
  colomboDateTime,
  dateOnlyUtc,
  earliestLastWorkingDay,
  resignedAtAfterLastWorkingDay,
  handoverSlots,
  hasCompletedOneYear,
  isHandoverTimeAllowed,
  progressPercent,
  remainingWorkingDays,
  serviceDurationParts,
} from './staff-requests.rules';

const ACTIVE_RESIGNATION: ResignationStatus[] = [
  ResignationStatus.WITHDRAWAL_OPEN,
  ResignationStatus.CONFIRMED,
  ResignationStatus.COMPLETED,
];

const listPersonSelect = {
  ...personNameSelect,
  employeeId: true,
  email: true,
  designation: true,
  joinedAt: true,
  status: true,
  role: true,
  staffType: true,
  supervisorId: true,
  departmentId: true,
  department: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

const employeeSelect = {
  ...listPersonSelect,
  shift: { select: { offDays: true } },
  workSchedules: { select: { dayOfWeek: true, isWorking: true } },
} satisfies Prisma.UserSelect;

const staffRequestDocumentMeta = {
  id: true,
  requestId: true,
  userId: true,
  fileName: true,
  createdAt: true,
} satisfies Prisma.StaffRequestDocumentSelect;

const resignationListInclude = {
  user: { select: employeeSelect },
  handoverItems: { orderBy: { assetCode: 'asc' as const } },
} satisfies Prisma.ResignationRequestInclude;

const resignationDetailInclude = {
  ...resignationListInclude,
  auditEvents: {
    orderBy: { createdAt: 'asc' as const },
    include: { actor: { select: personNameSelect } },
  },
} satisfies Prisma.ResignationRequestInclude;

@Injectable()
export class StaffRequestsService {
  private hrAdminCalendarSynced = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  async eligibility(userId: string) {
    const user = await this.requireActiveStaff(userId);
    const duration = user.joinedAt
      ? serviceDurationParts(user.joinedAt)
      : { years: 0, months: 0, days: 0 };
    const today = colomboDateKey();
    return {
      joinedAt: user.joinedAt,
      serviceDuration: duration,
      serviceLetterEligible: hasCompletedOneYear(user.joinedAt),
      earliestLastWorkingDay: earliestLastWorkingDay(),
      handoverSlots: handoverSlots(),
      today,
    };
  }

  async listMine(userId: string) {
    await this.requireActiveStaff(userId);
    const [requests, resignation, hrMeetings] = await Promise.all([
      this.prisma.staffRequest.findMany({
        where: { userId },
        select: {
          id: true,
          userId: true,
          type: true,
          addressedTo: true,
          subject: true,
          purpose: true,
          additionalInfo: true,
          status: true,
          createdAt: true,
          documents: {
            select: staffRequestDocumentMeta,
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.resignationRequest.findFirst({
        where: { userId, status: { in: ACTIVE_RESIGNATION } },
        include: resignationListInclude,
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.hrMeetingRequest.findMany({
        where: { userId, cancelledAt: null },
        select: {
          id: true,
          meetingAt: true,
          meetingEndAt: true,
          reason: true,
          location: true,
          bookingId: true,
          createdAt: true,
        },
        orderBy: { meetingAt: 'desc' },
        take: 20,
      }),
    ]);
    const serialized = resignation
      ? (await this.serializeResignations([resignation]))[0]
      : null;
    return { requests, resignation: serialized, hrMeetings };
  }

  async createStaffRequest(dto: CreateStaffRequestDto) {
    const user = await this.requireActiveStaff(dto.userId);
    if (
      dto.type === StaffRequestType.SERVICE_LETTER &&
      !hasCompletedOneYear(user.joinedAt)
    ) {
      throw new BadRequestException(
        'A service letter can be requested after one full year of service',
      );
    }
    const created = await this.prisma.staffRequest.create({
      data: {
        userId: user.id,
        type: dto.type,
        addressedTo: dto.addressedTo.trim(),
        subject: dto.subject.trim(),
        purpose: dto.purpose.trim(),
        additionalInfo: dto.additionalInfo?.trim() || null,
      },
    });
    const hrIds = await this.roleUserIds(Role.HR);
    await this.notifications.createMany(
      hrIds.map((id) => ({
        userId: id,
        type: NotificationType.STAFF_REQUEST_SUBMITTED,
        title: 'New staff request',
        message: `${formatPersonName(user)} submitted a ${labelRequestType(dto.type)} request.`,
        staffRequestId: created.id,
      })),
    );
    return created;
  }

  async listStaffRequests(actorUserId: string) {
    const actor = await this.requireActor(actorUserId);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can review staff letter requests');
    }
    const rows = await this.prisma.staffRequest.findMany({
      select: {
        id: true,
        userId: true,
        type: true,
        addressedTo: true,
        subject: true,
        purpose: true,
        additionalInfo: true,
        status: true,
        createdAt: true,
        user: { select: listPersonSelect },
        documents: {
          select: staffRequestDocumentMeta,
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    return groupStaffRequestsByEmployee(rows);
  }

  async uploadStaffRequestDocument(
    id: string,
    dto: UploadStaffRequestDocumentDto,
  ) {
    const [actor, request, limits] = await Promise.all([
      this.requireActor(dto.actorUserId),
      this.prisma.staffRequest.findUnique({
        where: { id },
        select: {
          id: true,
          userId: true,
          type: true,
          subject: true,
          status: true,
          _count: { select: { documents: true } },
        },
      }),
      this.settings.getUploadLimits(),
    ]);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can upload request documents');
    }
    if (!request) throw new NotFoundException('Request not found');
    if (
      request.status !== StaffRequestStatus.PENDING ||
      request._count.documents > 0
    ) {
      throw new ConflictException(
        'A document has already been submitted and handed over for this request',
      );
    }

    const fileName = dto.fileName.trim();
    const fileUrl = withDocumentDataUrlMime(dto.fileUrl.trim(), fileName);
    await assertUpload({
      kind: 'document',
      fileName,
      dataUrl: fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.staffRequestDocument.create({
        data: {
          requestId: request.id,
          userId: request.userId,
          uploadedById: actor.id,
          fileName,
          fileUrl,
        },
        select: staffRequestDocumentMeta,
      });
      await tx.staffRequest.update({
        where: { id: request.id },
        data: {
          status: StaffRequestStatus.COMPLETED,
          completedById: actor.id,
          completedAt: now,
        },
      });
      return doc;
    });

    await this.notifications.create({
      userId: request.userId,
      type: NotificationType.STAFF_REQUEST_COMPLETED,
      title: 'HR submitted your document',
      message: `HR submitted your ${labelRequestType(request.type)} document. Please check your Profile → Files section.`,
      staffRequestId: request.id,
    });
    return created;
  }

  async listStaffRequestFiles(actorUserId: string, userId?: string) {
    const actor = await this.requireActor(actorUserId);
    const targetUserId = userId?.trim() || actorUserId;
    const canViewAll =
      actor.role === Role.HR ||
      (actor.role === Role.DI &&
        actor.email?.trim().toLowerCase() === 'it@scot.lk');
    if (targetUserId !== actor.id && !canViewAll) {
      throw new ForbiddenException(
        'You can only view your own request documents',
      );
    }
    return this.prisma.staffRequestDocument.findMany({
      where: { userId: targetUserId },
      select: {
        ...staffRequestDocumentMeta,
        request: {
          select: {
            id: true,
            type: true,
            subject: true,
            status: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getStaffRequestFile(id: string, actorUserId: string) {
    const actor = await this.requireActor(actorUserId);
    const file = await this.prisma.staffRequestDocument.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        fileName: true,
        fileUrl: true,
      },
    });
    if (!file) throw new NotFoundException('Document not found');
    const canViewAll =
      actor.role === Role.HR ||
      (actor.role === Role.DI &&
        actor.email?.trim().toLowerCase() === 'it@scot.lk');
    if (file.userId !== actor.id && !canViewAll) {
      throw new ForbiddenException('You cannot download this document');
    }
    return file;
  }

  async completeStaffRequest(id: string, actorUserId: string) {
    const actor = await this.requireActor(actorUserId);
    if (actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can complete staff requests');
    }
    const existing = await this.prisma.staffRequest.findUnique({
      where: { id },
      select: { id: true, userId: true, type: true, status: true },
    });
    if (!existing) throw new NotFoundException('Request not found');
    if (existing.status !== StaffRequestStatus.PENDING) {
      throw new ConflictException('This request is already closed');
    }
    const updated = await this.prisma.staffRequest.update({
      where: { id },
      data: {
        status: StaffRequestStatus.COMPLETED,
        completedById: actor.id,
        completedAt: new Date(),
      },
    });
    await this.notifications.create({
      userId: existing.userId,
      type: NotificationType.STAFF_REQUEST_COMPLETED,
      title: 'Request completed',
      message: `HR completed your ${labelRequestType(existing.type)} request.`,
      staffRequestId: existing.id,
    });
    return updated;
  }

  async createHrMeeting(dto: CreateHrMeetingDto) {
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      !timePattern.test(dto.meetingTime) ||
      !timePattern.test(dto.meetingEndTime)
    ) {
      throw new BadRequestException(
        'Choose a valid meeting start and end time',
      );
    }
    const meetingHour = Number(dto.meetingTime.slice(0, 2));
    if (meetingHour < 8 || meetingHour >= 18) {
      throw new BadRequestException(
        'HR meetings must start between 08:00 and 18:00',
      );
    }
    if (dto.meetingEndTime <= dto.meetingTime) {
      throw new BadRequestException(
        'Meeting end time must be after the start time',
      );
    }
    if (dto.meetingEndTime > '18:00') {
      throw new BadRequestException('HR meetings must end by 18:00');
    }
    const day = dto.meetingDate.slice(0, 10);
    const start = colomboDateTime(day, dto.meetingTime);
    const end = colomboDateTime(day, dto.meetingEndTime);
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Choose a future meeting date and time');
    }
    const [employee, hrUser, hrAdmin, classroom, settings] = await Promise.all([
      this.requireActiveStaff(dto.userId),
      this.resolveHrManager(),
      this.resolveHrAdmin(),
      this.prisma.classroom.findFirst({
        where: {
          name: { equals: BOARDROOM_NAME, mode: 'insensitive' },
          isActive: true,
        },
        select: { id: true, name: true },
      }),
      this.prisma.systemSettings.findUnique({
        where: { id: 'default' },
        select: { classroomLeadTimeHours: true },
      }),
    ]);
    if (!classroom) {
      throw new BadRequestException(
        'Boardroom is not available in the classroom catalog',
      );
    }

    // Enforce campus holidays & booking-closed days (including statutory holidays)
    const holiday = await this.holidays.findHolidayForDate(day, {
      staffType: employee.staffType,
      includeAllHolidays: true,
    });
    if (holiday) {
      throw new BadRequestException(
        `HR meetings cannot be booked on ${day} (${holiday.name}). Choose a working day.`,
      );
    }

    // Enforce classroom lead-time setting
    const leadHours =
      settings?.classroomLeadTimeHours ?? DEFAULT_CLASSROOM_LEAD_TIME_HOURS;
    if (leadHours > 0 && start.getTime() < Date.now() + leadHours * 3_600_000) {
      throw new BadRequestException(
        `${classroom.name} must be booked at least ${leadHours} hour${leadHours === 1 ? '' : 's'} in advance`,
      );
    }

    const attendeeIds = [
      ...new Set(
        [employee.id, hrUser.id, hrAdmin?.id].filter((id): id is string =>
          Boolean(id),
        ),
      ),
    ];

    // Block if any participant is on approved full-day leave on that date
    const dayDate = dateOnlyUtc(day);
    const leaveConflict = await this.prisma.leaveRequest.findFirst({
      where: {
        userId: { in: attendeeIds },
        status: LeaveStatus.APPROVED,
        isHalfDay: false,
        shortLeaveDuration: null,
        startDate: { lte: dayDate },
        endDate: { gte: dayDate },
      },
      select: {
        userId: true,
        user: { select: personNameSelect },
      },
    });
    if (leaveConflict) {
      throw new ConflictException(
        `${formatPersonName(leaveConflict.user)} is on approved leave on ${day}. Choose another date.`,
      );
    }

    const meeting = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM classrooms WHERE id = ${classroom.id} FOR UPDATE`;
      const clash = await tx.booking.findFirst({
        where: {
          classroomId: classroom.id,
          status: BookingStatus.CONFIRMED,
          startDateTime: { lt: end },
          endDateTime: { gt: start },
        },
        select: { id: true },
      });
      if (clash) {
        throw new ConflictException(
          'The Boardroom is already booked for that time',
        );
      }
      const attendeeBusy = await tx.booking.findFirst({
        where: {
          status: BookingStatus.CONFIRMED,
          startDateTime: { lt: end },
          endDateTime: { gt: start },
          OR: [
            { userId: { in: attendeeIds } },
            { bookedFor: { some: { userId: { in: attendeeIds } } } },
          ],
        },
        select: {
          userId: true,
          user: { select: personNameSelect },
          bookedFor: {
            where: { userId: { in: attendeeIds } },
            select: { user: { select: personNameSelect } },
          },
        },
      });
      if (attendeeBusy) {
        const who =
          attendeeBusy.bookedFor[0]?.user ??
          (attendeeIds.includes(attendeeBusy.userId)
            ? attendeeBusy.user
            : null);
        throw new ConflictException(
          `${who ? formatPersonName(who) : 'A participant'} already has another booking during that time`,
        );
      }
      const booking = await tx.booking.create({
        data: {
          type: BookingType.CLASSROOM,
          classroomId: classroom.id,
          userId: employee.id,
          startDateTime: start,
          endDateTime: end,
          seatCount: attendeeIds.length,
          departmentId: employee.departmentId,
          reasonType: BookingReasonType.OTHER,
          reason: 'HR Meeting',
          specialNote: null,
          bookedFor: {
            create: attendeeIds.map((userId) => ({ userId })),
          },
        },
      });
      const created = await tx.hrMeetingRequest.create({
        data: {
          userId: employee.id,
          hrUserId: hrUser.id,
          meetingAt: start,
          meetingEndAt: end,
          reason: dto.reason.trim(),
          location: classroom.name,
          bookingId: booking.id,
        },
      });
      const details = {
        employeeName: formatPersonName(employee),
        employeeId: employee.employeeId,
        reason: dto.reason.trim(),
        location: classroom.name,
        bookingId: booking.id,
      };
      await tx.campusCalendarEvent.createMany({
        data: attendeeIds.map((userId) => ({
          userId,
          meetingId: created.id,
          bookingId: booking.id,
          kind: CampusCalendarEventKind.HR_MEETING,
          title: `HR meeting · ${formatPersonName(employee)}`,
          details,
          startAt: start,
          endAt: end,
        })),
      });
      return created;
    });

    const notifyIds = [
      ...new Set(
        [hrUser.id, hrAdmin?.id].filter((id): id is string => Boolean(id)),
      ),
    ];
    await this.notifications.createMany(
      notifyIds.map((userId) => ({
        userId,
        type: NotificationType.HR_MEETING_REQUESTED,
        title: 'HR meeting requested',
        message: `${formatPersonName(employee)} asked to meet on ${dto.meetingDate.slice(0, 10)} from ${dto.meetingTime} to ${dto.meetingEndTime} in the Boardroom.`,
      })),
    );
    return meeting;
  }

  async boardroomAvailability(actorUserId: string, date: string) {
    const actor = await this.requireActor(actorUserId);
    const day = date.slice(0, 10);
    const [classroom, settings, hrUser, hrAdmin] = await Promise.all([
      this.prisma.classroom.findFirst({
        where: {
          name: { equals: BOARDROOM_NAME, mode: 'insensitive' },
          isActive: true,
        },
        select: { id: true, name: true },
      }),
      this.prisma.systemSettings.findUnique({
        where: { id: 'default' },
        select: { classroomLeadTimeHours: true },
      }),
      this.resolveHrManager().catch(() => null),
      this.resolveHrAdmin().catch(() => null),
    ]);
    if (!classroom) {
      throw new BadRequestException(
        'Boardroom is not available in the classroom catalog',
      );
    }

    const attendeeIds = [
      ...new Set(
        [actor.id, hrUser?.id, hrAdmin?.id].filter((id): id is string =>
          Boolean(id),
        ),
      ),
    ];
    const start = colomboDateTime(day, '08:00');
    const end = colomboDateTime(day, '18:00');
    const dayDate = dateOnlyUtc(day);
    const [holiday, leaveConflict, bookedRows] = await Promise.all([
      this.holidays.findHolidayForDate(day, {
        staffType: actor.staffType,
        includeAllHolidays: true,
      }),
      this.prisma.leaveRequest.findFirst({
        where: {
          userId: { in: attendeeIds },
          status: LeaveStatus.APPROVED,
          isHalfDay: false,
          shortLeaveDuration: null,
          startDate: { lte: dayDate },
          endDate: { gte: dayDate },
        },
        select: { user: { select: personNameSelect } },
      }),
      this.prisma.booking.findMany({
        where: {
          status: BookingStatus.CONFIRMED,
          startDateTime: { lt: end },
          endDateTime: { gt: start },
          OR: [
            { classroomId: classroom.id },
            { userId: { in: attendeeIds } },
            { bookedFor: { some: { userId: { in: attendeeIds } } } },
          ],
        },
        select: { startDateTime: true, endDateTime: true, classroomId: true },
        orderBy: { startDateTime: 'asc' },
        take: 100,
      }),
    ]);

    const blockedReason = holiday
      ? `${day} is a campus holiday (${holiday.name}). HR meetings cannot be booked on holidays.`
      : leaveConflict
        ? `${formatPersonName(leaveConflict.user)} is on approved leave on ${day}. Choose another date.`
        : null;

    const leadHours =
      settings?.classroomLeadTimeHours ?? DEFAULT_CLASSROOM_LEAD_TIME_HOURS;
    const minStartMs = Date.now() + leadHours * 3_600_000;

    const booked = bookedRows
      .filter((row) => row.classroomId === classroom.id)
      .map((row) => ({
        start: colomboClock(row.startDateTime),
        end: colomboClock(row.endDateTime),
      }));
    const slots: Array<{ start: string; end: string; available: boolean }> = [];
    for (let minutes = 8 * 60; minutes < 18 * 60; minutes += 30) {
      const slotStart = clockFromMinutes(minutes);
      const slotEnd = clockFromMinutes(minutes + 30);
      const slotStartAt = colomboDateTime(day, slotStart);
      const slotEndAt = colomboDateTime(day, slotEnd);
      const available =
        !blockedReason &&
        slotStartAt.getTime() > minStartMs &&
        !bookedRows.some(
          (row) =>
            row.startDateTime < slotEndAt && row.endDateTime > slotStartAt,
        );
      slots.push({ start: slotStart, end: slotEnd, available });
    }
    return {
      date: day,
      location: classroom.name,
      blockedReason,
      holidayName: holiday?.name ?? null,
      booked,
      slots,
    };
  }

  async cancelHrMeeting(id: string, dto: WithdrawResignationDto) {
    const actor = await this.requireActor(dto.userId);
    const meeting = await this.prisma.hrMeetingRequest.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        hrUserId: true,
        bookingId: true,
        meetingAt: true,
        cancelledAt: true,
      },
    });
    if (!meeting) throw new NotFoundException('HR meeting not found');
    if (meeting.cancelledAt) {
      throw new BadRequestException('This HR meeting is already cancelled');
    }
    const isAllowed =
      meeting.userId === actor.id ||
      meeting.hrUserId === actor.id ||
      actor.role === Role.HR;
    if (!isAllowed) {
      throw new ForbiddenException('You cannot cancel this HR meeting');
    }
    const reason = dto.reason?.trim() || 'Cancelled by participant';
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.hrMeetingRequest.update({
        where: { id },
        data: { cancelledAt: now },
      });
      if (meeting.bookingId) {
        await tx.booking.updateMany({
          where: { id: meeting.bookingId, status: BookingStatus.CONFIRMED },
          data: { status: BookingStatus.CANCELLED, cancelledReason: reason },
        });
      }
      await tx.campusCalendarEvent.updateMany({
        where: {
          OR: [
            { meetingId: id },
            ...(meeting.bookingId ? [{ bookingId: meeting.bookingId }] : []),
          ],
          cancelledAt: null,
        },
        data: { cancelledAt: now, cancelReason: reason },
      });
    });

    const hrAdmin = await this.resolveHrAdmin();
    const notifyIds = [
      ...new Set(
        [meeting.userId, meeting.hrUserId, hrAdmin?.id].filter(
          (uid): uid is string => Boolean(uid) && uid !== actor.id,
        ),
      ),
    ];
    if (notifyIds.length > 0) {
      await this.notifications.createMany(
        notifyIds.map((userId) => ({
          userId,
          type: NotificationType.HR_MEETING_CANCELLED,
          title: 'HR meeting cancelled',
          message: `${formatPersonName(actor)} cancelled the Boardroom HR meeting on ${colomboDateKey(meeting.meetingAt)}.`,
        })),
      );
    }
    return { ok: true };
  }

  async submitResignation(dto: CreateResignationDto) {
    const employee = await this.requireActiveStaff(dto.userId);
    const existing = await this.prisma.resignationRequest.findFirst({
      where: { userId: employee.id, status: { in: ACTIVE_RESIGNATION } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'You already have an active resignation request',
      );
    }

    const lastWorkingDay = dto.lastWorkingDay.slice(0, 10);
    const earliest = earliestLastWorkingDay();
    if (lastWorkingDay < earliest) {
      throw new BadRequestException(
        `Last working day must be on or after ${earliest}`,
      );
    }
    if (!isHandoverTimeAllowed(dto.handoverTime)) {
      throw new BadRequestException(
        'Asset handover time must be between 09:00 and 16:00',
      );
    }
    const handoverDate = dto.handoverDate.slice(0, 10);
    if (handoverDate > lastWorkingDay) {
      throw new BadRequestException(
        'Asset handover cannot be after the last working day',
      );
    }
    const handoverAt = colomboDateTime(handoverDate, dto.handoverTime);
    if (handoverAt.getTime() <= Date.now()) {
      throw new BadRequestException('Choose a future asset handover time');
    }

    const offDays = this.offDaysFor(employee);
    const holidays = await this.holidayKeys(
      colomboDateKey(),
      addWorkingDays(colomboDateKey(), 20, offDays, new Set()),
      employee.staffType,
    );
    const withdrawalDeadlineKey = addWorkingDays(
      colomboDateKey(),
      WITHDRAWAL_WORKING_DAYS,
      offDays,
      holidays,
    );
    const withdrawalDeadline = colomboDateTime(withdrawalDeadlineKey, '23:59');
    const recipients = await this.resignationAudience(employee);

    const created = await this.prisma.$transaction(async (tx) => {
      const resignation = await tx.resignationRequest.create({
        data: {
          userId: employee.id,
          reason: dto.reason.trim(),
          lastWorkingDay: dateOnlyUtc(lastWorkingDay),
          handoverAt,
          withdrawalDeadline,
        },
      });
      await tx.resignationAuditEvent.create({
        data: {
          resignationId: resignation.id,
          actorId: employee.id,
          action: 'SUBMITTED',
          nextStatus: ResignationStatus.WITHDRAWAL_OPEN,
          note: dto.reason.trim(),
        },
      });
      await this.writeResignationCalendar(
        tx,
        resignation.id,
        employee,
        lastWorkingDay,
        handoverAt,
        recipients,
      );
      return resignation;
    });
    await this.notifications.safeCreateMany(
      recipients
        .filter((id) => id !== employee.id)
        .map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_SUBMITTED,
          title: 'Resignation submitted',
          message: `${formatPersonName(employee)} submitted a resignation. Last working day ${lastWorkingDay}.`,
          resignationRequestId: created.id,
        })),
      { skipEntityCheck: true, context: 'staff-requests.submitResignation' },
    );
    return this.getResignation(created.id, employee.id, employee.role);
  }

  async withdrawResignation(id: string, dto: WithdrawResignationDto) {
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      include: { user: { select: employeeSelect } },
    });
    if (!resignation) throw new NotFoundException('Resignation not found');
    if (resignation.userId !== dto.userId) {
      throw new ForbiddenException(
        'You can only withdraw your own resignation',
      );
    }
    if (resignation.status !== ResignationStatus.WITHDRAWAL_OPEN) {
      throw new BadRequestException(
        'This resignation can no longer be withdrawn',
      );
    }
    if (resignation.withdrawalDeadline.getTime() < Date.now()) {
      throw new BadRequestException('The withdrawal period has ended');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.resignationRequest.update({
        where: { id },
        data: {
          status: ResignationStatus.WITHDRAWN,
          withdrawnAt: new Date(),
          withdrawalReason: dto.reason.trim(),
        },
      });
      await tx.campusCalendarEvent.updateMany({
        where: { resignationId: id, cancelledAt: null },
        data: { cancelledAt: new Date(), cancelReason: dto.reason.trim() },
      });
      await tx.resignationAuditEvent.create({
        data: {
          resignationId: id,
          actorId: dto.userId,
          action: 'WITHDRAWN',
          previousStatus: resignation.status,
          nextStatus: ResignationStatus.WITHDRAWN,
          note: dto.reason.trim(),
        },
      });
    });

    const recipients = await this.resignationAudience(resignation.user);
    await this.notifications.safeCreateMany(
      recipients
        .filter((userId) => userId !== resignation.userId)
        .map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_WITHDRAWN,
          title: 'Resignation withdrawn',
          message: `${formatPersonName(resignation.user)} withdrew the resignation. Reason: ${dto.reason.trim()}`,
          resignationRequestId: id,
        })),
      { skipEntityCheck: true, context: 'staff-requests.withdrawResignation' },
    );
    return { ok: true };
  }

  async listResignations(actorUserId: string, _actorRole?: Role) {
    const actor = await this.requireActor(actorUserId);
    // Always trust the verified DB role, never client-supplied query actorRole.
    const where = this.resignationScope(actor, actor.role);
    const rows = await this.prisma.resignationRequest.findMany({
      where,
      include: resignationListInclude,
      orderBy: { submittedAt: 'desc' },
      take: 100,
    });
    return this.serializeResignations(rows);
  }

  async getResignation(id: string, actorUserId: string, _actorRole?: Role) {
    const actor = await this.requireActor(actorUserId);
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      include: resignationDetailInclude,
    });
    if (!resignation) throw new NotFoundException('Resignation not found');
    this.assertCanView(actor, actor.role, resignation.user);
    return (await this.serializeResignations([resignation]))[0];
  }

  async initiateWorkHandover(id: string, dto: HandoverActionDto) {
    return this.updateWorkHandover(id, dto, 'INITIATED');
  }

  async completeWorkHandover(id: string, dto: HandoverActionDto) {
    return this.updateWorkHandover(id, dto, 'COMPLETED');
  }

  async confirmAdminHandover(id: string, dto: ConfirmAssetHandoverDto) {
    return this.confirmAssetHandover(
      id,
      dto,
      AssetCategory.NON_IT,
      Role.ADMIN_LOGISTICS,
    );
  }

  async confirmItHandover(id: string, dto: ConfirmAssetHandoverDto) {
    return this.confirmAssetHandover(id, dto, AssetCategory.IT, Role.DI);
  }

  async listAssignedAssets(
    id: string,
    actorUserId: string,
    category: AssetCategory,
  ) {
    const actor = await this.requireActor(actorUserId);
    if (
      category === AssetCategory.NON_IT &&
      actor.role !== Role.ADMIN_LOGISTICS
    ) {
      throw new ForbiddenException(
        'Only Administration can review Non-IT assets',
      );
    }
    if (category === AssetCategory.IT && actor.role !== Role.DI) {
      throw new ForbiddenException('Only IT can review IT assets');
    }
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        status: true,
        workHandoverStatus: true,
        adminHandoverStatus: true,
      },
    });
    if (!resignation) throw new NotFoundException('Resignation not found');
    if (
      resignation.status !== ResignationStatus.CONFIRMED &&
      resignation.status !== ResignationStatus.COMPLETED &&
      resignation.status !== ResignationStatus.RESIGNED
    ) {
      throw new BadRequestException(
        'Asset handover starts after the withdrawal period ends',
      );
    }
    const assignments = await this.prisma.assetAssignment.findMany({
      where: {
        userId: resignation.userId,
        returnedAt: null,
        asset: { category },
      },
      select: {
        id: true,
        assignedAt: true,
        notes: true,
        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            type: true,
            brand: true,
            model: true,
            serialNumber: true,
            condition: true,
            specifications: true,
            category: true,
            status: true,
          },
        },
      },
      orderBy: { assignedAt: 'asc' },
    });
    return assignments.map((row) => ({
      assignmentId: row.id,
      assignedAt: row.assignedAt,
      notes: row.notes,
      asset: row.asset,
    }));
  }

  async calendarEvents(actorUserId: string, from: string, to: string) {
    const actor = await this.requireActor(actorUserId);
    try {
      await this.ensureHrAdminMeetingCalendar(actor.id);
    } catch {
      // Calendar reads still succeed if a backfill write fails.
    }
    const start = colomboDateTime(from.slice(0, 10), '00:00');
    const end = colomboDateTime(to.slice(0, 10), '23:59');
    return this.prisma.campusCalendarEvent.findMany({
      where: {
        userId: actorUserId,
        cancelledAt: null,
        startAt: { lte: end },
        endAt: { gte: start },
      },
      orderBy: { startAt: 'asc' },
      take: 200,
    });
  }

  async syncDueResignations() {
    const now = new Date();
    const [open, ready] = await Promise.all([
      this.prisma.resignationRequest.findMany({
        where: {
          status: ResignationStatus.WITHDRAWAL_OPEN,
          withdrawalDeadline: { lte: now },
        },
        select: {
          id: true,
          userId: true,
          user: { select: listPersonSelect },
        },
        orderBy: { withdrawalDeadline: 'asc' },
        take: 50,
      }),
      this.prisma.resignationRequest.findMany({
        where: {
          status: {
            in: [ResignationStatus.CONFIRMED, ResignationStatus.COMPLETED],
          },
          resignedAppliedAt: null,
        },
        select: {
          id: true,
          userId: true,
          status: true,
          lastWorkingDay: true,
          user: { select: listPersonSelect },
        },
        orderBy: { lastWorkingDay: 'asc' },
        take: 50,
      }),
    ]);

    const due = ready.filter((row) => {
      return (
        resignedAtAfterLastWorkingDay(row.lastWorkingDay).getTime() <=
        now.getTime()
      );
    });

    if (open.length === 0 && due.length === 0) return;
    const officers = await this.officerIds();

    if (open.length > 0) {
      const audiences = await this.audiencesFor(
        open.map((row) => row.user),
        officers,
      );
      const claimedOpen = await this.prisma.$transaction(async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(781235)`;
        }
        const eligible = await tx.resignationRequest.findMany({
          where: {
            id: { in: open.map((row) => row.id) },
            status: ResignationStatus.WITHDRAWAL_OPEN,
          },
          select: { id: true },
        });
        if (eligible.length === 0) return [];
        const eligibleIds = new Set(eligible.map((r) => r.id));
        const claimed = open.filter((row) => eligibleIds.has(row.id));
        await tx.resignationRequest.updateMany({
          where: {
            id: { in: claimed.map((row) => row.id) },
            status: ResignationStatus.WITHDRAWAL_OPEN,
          },
          data: { status: ResignationStatus.CONFIRMED, confirmedAt: now },
        });
        await tx.resignationAuditEvent.createMany({
          data: claimed.map((row) => ({
            resignationId: row.id,
            actorId: row.userId,
            action: 'WITHDRAWAL_EXPIRED',
            previousStatus: ResignationStatus.WITHDRAWAL_OPEN,
            nextStatus: ResignationStatus.CONFIRMED,
          })),
        });
        return claimed;
      });
      if (claimedOpen.length > 0) {
        await this.notifications.safeCreateMany(
          claimedOpen.flatMap((row) =>
            (audiences.get(row.userId) ?? []).map((userId) => ({
              userId,
              type: NotificationType.RESIGNATION_CONFIRMED,
              title: 'Resignation confirmed',
              message: `${formatPersonName(row.user)} entered the permanent offboarding workflow.`,
              resignationRequestId: row.id,
            })),
          ),
          { skipEntityCheck: true, context: 'staff-requests.syncConfirmed' },
        );
      }
    }

    if (due.length > 0) {
      const audiences = await this.audiencesFor(
        due.map((row) => row.user),
        officers,
      );
      const claimedDue = await this.prisma.$transaction(async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(781236)`;
        }
        const eligible = await tx.resignationRequest.findMany({
          where: {
            id: { in: due.map((row) => row.id) },
            resignedAppliedAt: null,
            status: {
              in: [ResignationStatus.CONFIRMED, ResignationStatus.COMPLETED],
            },
          },
          select: { id: true },
        });
        if (eligible.length === 0) return [];
        const eligibleIds = new Set(eligible.map((r) => r.id));
        const claimed = due.filter((row) => eligibleIds.has(row.id));

        const usersByLastDay = new Map<string, { date: Date; ids: string[] }>();
        for (const row of claimed) {
          const key = row.lastWorkingDay.toISOString().slice(0, 10);
          const bucket = usersByLastDay.get(key) ?? {
            date: row.lastWorkingDay,
            ids: [],
          };
          bucket.ids.push(row.userId);
          usersByLastDay.set(key, bucket);
        }
        for (const bucket of usersByLastDay.values()) {
          await tx.user.updateMany({
            where: { id: { in: bucket.ids } },
            data: {
              status: EmploymentStatus.RESIGNED,
              resignedAt: bucket.date,
            },
          });
        }
        await tx.resignationRequest.updateMany({
          where: {
            id: { in: claimed.map((row) => row.id) },
            resignedAppliedAt: null,
          },
          data: { status: ResignationStatus.RESIGNED, resignedAppliedAt: now },
        });
        await tx.resignationAuditEvent.createMany({
          data: claimed.map((row) => ({
            resignationId: row.id,
            actorId: row.userId,
            action: 'MARKED_RESIGNED',
            previousStatus: row.status,
            nextStatus: ResignationStatus.RESIGNED,
          })),
        });
        await cleanupExitedUsers(
          tx,
          claimed.map((row) => ({
            id: row.userId,
            departmentId: row.user.departmentId,
          })),
          { now, reason: 'Employee resigned' },
        );
        return claimed;
      });
      for (const row of claimedDue) {
        invalidateActorGuardCache(this.prisma, row.userId);
      }
      if (claimedDue.length > 0) {
        await this.notifications.safeCreateMany(
          claimedDue.flatMap((row) =>
            (audiences.get(row.userId) ?? [])
              .filter((userId) => userId !== row.userId)
              .map((userId) => ({
                userId,
                type: NotificationType.RESIGNATION_COMPLETED,
                title: 'Employee marked resigned',
                message: `${formatPersonName(row.user)} is now marked Resigned.`,
                resignationRequestId: row.id,
              })),
          ),
          { skipEntityCheck: true, context: 'staff-requests.syncResigned' },
        );
      }
    }
  }

  private async updateWorkHandover(
    id: string,
    dto: HandoverActionDto,
    next: 'INITIATED' | 'COMPLETED',
  ) {
    const [actor, resignation] = await Promise.all([
      this.requireActor(dto.actorUserId),
      this.prisma.resignationRequest.findUnique({
        where: { id },
        include: { user: { select: employeeSelect } },
      }),
    ]);
    if (!resignation) throw new NotFoundException('Resignation not found');
    if (
      resignation.status !== ResignationStatus.CONFIRMED &&
      resignation.status !== ResignationStatus.COMPLETED &&
      resignation.status !== ResignationStatus.RESIGNED
    ) {
      throw new BadRequestException(
        'Work handover starts after the withdrawal period ends',
      );
    }
    const isSupervisor = resignation.user.supervisorId === actor.id;
    const isHod =
      actor.role === Role.HOD &&
      actor.departmentId &&
      actor.departmentId === resignation.user.departmentId;
    if (!isSupervisor && !isHod && actor.role !== Role.COO) {
      throw new ForbiddenException(
        'Only the supervisor or HOD can manage work handover',
      );
    }
    if (
      next === 'INITIATED' &&
      resignation.workHandoverStatus !== HandoverStageStatus.PENDING
    ) {
      throw new ConflictException('Work handover is already initiated');
    }
    if (
      next === 'COMPLETED' &&
      resignation.workHandoverStatus === HandoverStageStatus.COMPLETED
    ) {
      throw new ConflictException('Work handover is already completed');
    }
    if (
      next === 'COMPLETED' &&
      resignation.workHandoverStatus === HandoverStageStatus.PENDING
    ) {
      throw new BadRequestException(
        'Initiate work handover before completing it',
      );
    }

    const [updated, audience] = await Promise.all([
      this.prisma.$transaction(async (tx) => {
        const nextRow = await tx.resignationRequest.update({
          where: { id },
          data:
            next === 'INITIATED'
              ? {
                  workHandoverStatus: HandoverStageStatus.INITIATED,
                  workHandoverInitiatedAt: new Date(),
                  workHandoverInitiatedById: actor.id,
                  ...(resignation.adminHandoverStatus ===
                  HandoverStageStatus.PENDING
                    ? { adminHandoverStatus: HandoverStageStatus.INITIATED }
                    : {}),
                }
              : {
                  workHandoverStatus: HandoverStageStatus.COMPLETED,
                  workHandoverCompletedAt: new Date(),
                  workHandoverCompletedById: actor.id,
                  ...(resignation.adminHandoverStatus ===
                    HandoverStageStatus.COMPLETED &&
                  resignation.itHandoverStatus ===
                    HandoverStageStatus.COMPLETED &&
                  resignation.status !== ResignationStatus.RESIGNED
                    ? {
                        status: ResignationStatus.COMPLETED,
                        readyAt: new Date(),
                      }
                    : {}),
                },
          include: resignationListInclude,
        });
        await tx.resignationAuditEvent.create({
          data: {
            resignationId: id,
            actorId: actor.id,
            action:
              next === 'INITIATED'
                ? 'WORK_HANDOVER_INITIATED'
                : 'WORK_HANDOVER_COMPLETED',
            previousStatus: resignation.workHandoverStatus,
            nextStatus: next,
          },
        });
        return nextRow;
      }),
      this.resignationAudienceWithRoles(resignation.user),
    ]);

    const adminIdSet = new Set(audience.adminIds);
    const notices: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      resignationRequestId: string;
    }> = audience.allIds
      .filter(
        (userId) =>
          userId !== actor.id &&
          !(next === 'INITIATED' && adminIdSet.has(userId)),
      )
      .map((userId) => ({
        userId,
        type: NotificationType.RESIGNATION_WORK_HANDOVER,
        title:
          next === 'INITIATED'
            ? 'Work handover started'
            : 'Work handover completed',
        message: `${formatPersonName(actor)} ${next === 'INITIATED' ? 'started' : 'completed'} work handover for ${formatPersonName(resignation.user)}.`,
        resignationRequestId: id,
      }));
    if (next === 'INITIATED') {
      for (const userId of audience.adminIds) {
        if (userId === actor.id) continue;
        notices.push({
          userId,
          type: NotificationType.RESIGNATION_ADMIN_HANDOVER,
          title: 'Administration asset handover ready',
          message: `Work handover started for ${formatPersonName(resignation.user)} — please collect Non-IT assets.`,
          resignationRequestId: id,
        });
      }
    } else if (
      resignation.adminHandoverStatus === HandoverStageStatus.COMPLETED &&
      resignation.itHandoverStatus === HandoverStageStatus.COMPLETED
    ) {
      for (const userId of audience.allIds) {
        if (userId === actor.id) continue;
        notices.push({
          userId,
          type: NotificationType.RESIGNATION_READY,
          title: 'Offboarding ready for HR',
          message: `All offboarding stages are complete — ${formatPersonName(resignation.user)} should visit HR for final formalities.`,
          resignationRequestId: id,
        });
      }
    }

    const [serialized] = await Promise.all([
      this.serializeResignations([updated]),
      notices.length > 0
        ? this.notifications.safeCreateMany(notices, {
            skipEntityCheck: true,
            context: 'staff-requests.updateWorkHandover',
          })
        : Promise.resolve([]),
    ]);
    return serialized[0];
  }

  private async confirmAssetHandover(
    id: string,
    dto: ConfirmAssetHandoverDto,
    category: AssetCategory,
    requiredRole: Role,
  ) {
    const [actor, resignation] = await Promise.all([
      this.requireActor(dto.actorUserId),
      this.prisma.resignationRequest.findUnique({
        where: { id },
        include: { user: { select: employeeSelect } },
      }),
    ]);
    if (actor.role !== requiredRole) {
      throw new ForbiddenException('You cannot confirm this handover stage');
    }
    if (!resignation) throw new NotFoundException('Resignation not found');
    if (
      resignation.status !== ResignationStatus.CONFIRMED &&
      resignation.status !== ResignationStatus.COMPLETED &&
      resignation.status !== ResignationStatus.RESIGNED
    ) {
      throw new BadRequestException(
        'Asset handover starts after the withdrawal period ends',
      );
    }
    if (
      category === AssetCategory.NON_IT &&
      resignation.adminHandoverStatus === HandoverStageStatus.COMPLETED
    ) {
      throw new ConflictException(
        'Administration handover is already completed',
      );
    }
    if (
      category === AssetCategory.IT &&
      resignation.adminHandoverStatus !== HandoverStageStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'Administration (Non-IT) asset handover must be completed before IT asset handover',
      );
    }
    if (
      category === AssetCategory.IT &&
      resignation.itHandoverStatus === HandoverStageStatus.COMPLETED
    ) {
      throw new ConflictException('IT handover is already completed');
    }

    const [assignments, audience] = await Promise.all([
      this.prisma.assetAssignment.findMany({
        where: {
          userId: resignation.userId,
          returnedAt: null,
          asset: { category },
        },
        select: {
          id: true,
          assetId: true,
          notes: true,
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              category: true,
              status: true,
              condition: true,
            },
          },
        },
      }),
      this.resignationAudienceWithRoles(resignation.user),
    ]);
    const byId = new Map(assignments.map((row) => [row.id, row]));
    for (const item of dto.items) {
      if (!byId.has(item.assignmentId)) {
        throw new BadRequestException(
          'One or more assets are no longer assigned to this employee',
        );
      }
      const isDamagedReturn =
        item.returned && item.condition === AssetCondition.DAMAGED;
      if ((!item.returned || isDamagedReturn) && !item.notes?.trim()) {
        const asset = byId.get(item.assignmentId)!.asset;
        throw new BadRequestException(
          `Enter an exception note for ${asset.assetCode} (${!item.returned ? 'not returned' : 'damaged'})`,
        );
      }
    }
    const uniqueAssignmentIds = new Set(dto.items.map((item) => item.assignmentId));
    if (uniqueAssignmentIds.size !== dto.items.length) {
      throw new BadRequestException(
        'Duplicate asset assignments cannot be submitted in handover review',
      );
    }
    if (assignments.length > 0 && uniqueAssignmentIds.size !== assignments.length) {
      throw new BadRequestException(
        'Review every assigned asset before submitting',
      );
    }

    const returnedItems = dto.items.filter((item) => item.returned);
    const exceptionItems = dto.items.filter(
      (item) =>
        !item.returned ||
        item.exceptionFlag ||
        item.condition === AssetCondition.DAMAGED,
    );
    const notReturnedItems = dto.items.filter((item) => !item.returned);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "resignation_requests" WHERE id = ${id} FOR UPDATE`;
      }
      const locked = await tx.resignationRequest.findUnique({
        where: { id },
        select: {
          status: true,
          workHandoverStatus: true,
          adminHandoverStatus: true,
          itHandoverStatus: true,
        },
      });
      if (!locked) throw new NotFoundException('Resignation not found');
      if (locked.status === ResignationStatus.WITHDRAWN) {
        throw new ConflictException('Resignation has been withdrawn');
      }
      if (
        category === AssetCategory.NON_IT &&
        locked.adminHandoverStatus === HandoverStageStatus.COMPLETED
      ) {
        throw new ConflictException(
          'Administration handover is already completed',
        );
      }
      if (
        category === AssetCategory.IT &&
        locked.itHandoverStatus === HandoverStageStatus.COMPLETED
      ) {
        throw new ConflictException('IT handover is already completed');
      }

      const confirmedAt = new Date();
      if (dto.items.length > 0) {
        await tx.resignationHandoverItem.createMany({
          data: dto.items.map((item) => {
            const assignment = byId.get(item.assignmentId)!;
            const isException =
              !item.returned ||
              Boolean(item.exceptionFlag) ||
              item.condition === AssetCondition.DAMAGED;
            return {
              resignationId: id,
              assignmentId: assignment.id,
              assetId: assignment.assetId,
              category,
              assetCode: assignment.asset.assetCode,
              assetName: assignment.asset.name,
              returned: item.returned,
              condition: item.condition ?? null,
              exceptionFlag: isException,
              notes: item.notes?.trim() || null,
              confirmedAt,
            };
          }),
          skipDuplicates: true,
        });

        const returnedAssignments = returnedItems.map((item) =>
          byId.get(item.assignmentId)!,
        );
        if (returnedAssignments.length > 0) {
          await tx.assetAssignment.updateMany({
            where: {
              id: { in: returnedAssignments.map((row) => row.id) },
              returnedAt: null,
            },
            data: { returnedAt: confirmedAt },
          });

          const returnedAssetIds = [
            ...new Set(returnedAssignments.map((row) => row.assetId)),
          ];
          const [stillActive, stockDept] = await Promise.all([
            tx.assetAssignment.findMany({
              where: { assetId: { in: returnedAssetIds }, returnedAt: null },
              select: { assetId: true },
            }),
            this.stockDepartmentId(tx, category),
          ]);
          const stillAssigned = new Set(stillActive.map((row) => row.assetId));

          // Group returned asset updates by (makeAvailable, condition) so DB writes stay batched.
          const conditionByAssetId = new Map<
            string,
            AssetCondition | undefined
          >();
          for (const item of returnedItems) {
            const asg = byId.get(item.assignmentId)!;
            if (item.condition)
              conditionByAssetId.set(asg.assetId, item.condition);
          }

          const groups = new Map<
            string,
            { data: Prisma.AssetUncheckedUpdateManyInput; ids: string[] }
          >();
          for (const row of returnedAssignments) {
            const canFree =
              !stillAssigned.has(row.assetId) &&
              row.asset.status !== AssetStatus.RETIRED &&
              row.asset.status !== AssetStatus.UNDER_REPAIR;
            const nextCond = conditionByAssetId.get(row.assetId);
            if (!canFree && !nextCond) continue;
            const key = `${canFree ? 'FREE' : 'KEEP'}|${nextCond ?? 'KEEP'}`;
            const existing = groups.get(key);
            if (existing) {
              existing.ids.push(row.assetId);
            } else {
              groups.set(key, {
                ids: [row.assetId],
                data: {
                  ...(canFree
                    ? {
                        status: AssetStatus.AVAILABLE,
                        ...(stockDept
                          ? { currentDepartmentId: stockDept }
                          : {}),
                      }
                    : {}),
                  ...(nextCond ? { condition: nextCond } : {}),
                },
              });
            }
          }
          for (const group of groups.values()) {
            await tx.asset.updateMany({
              where: { id: { in: [...new Set(group.ids)] } },
              data: group.data,
            });
          }

          await tx.assetMovement.createMany({
            data: returnedItems.map((item) => {
              const assignment = byId.get(item.assignmentId)!;
              const noteText = item.notes?.trim();
              const condText =
                item.condition === AssetCondition.DAMAGED
                  ? ' [DAMAGED]'
                  : item.condition
                    ? ` [${item.condition}]`
                    : '';
              return {
                assetId: assignment.assetId,
                type: AssetMovementType.RETURNED,
                description: `Returned ${assignment.asset.assetCode} during offboarding${condText}${noteText ? `: ${noteText}` : ''}`,
                actorId: actor.id,
                metadata: {
                  userId: resignation.userId,
                  assignmentId: assignment.id,
                  resignationId: id,
                  condition: item.condition ?? null,
                  exceptionFlag: item.condition === AssetCondition.DAMAGED,
                },
              };
            }),
          });
        }

        if (notReturnedItems.length > 0) {
          await tx.assetMovement.createMany({
            data: notReturnedItems.map((item) => {
              const assignment = byId.get(item.assignmentId)!;
              const noteText = item.notes?.trim() ?? 'Not returned';
              return {
                assetId: assignment.assetId,
                type: AssetMovementType.UPDATED,
                description: `Offboarding exception for ${assignment.asset.assetCode} (not returned): ${noteText}`,
                actorId: actor.id,
                metadata: {
                  userId: resignation.userId,
                  assignmentId: assignment.id,
                  resignationId: id,
                  exceptionFlag: true,
                  returned: false,
                },
              };
            }),
          });
        }
      }

      const adminDone =
        category === AssetCategory.NON_IT
          ? HandoverStageStatus.COMPLETED
          : locked.adminHandoverStatus;
      const itDone =
        category === AssetCategory.IT
          ? HandoverStageStatus.COMPLETED
          : locked.itHandoverStatus;
      const allDone =
        locked.workHandoverStatus === HandoverStageStatus.COMPLETED &&
        adminDone === HandoverStageStatus.COMPLETED &&
        itDone === HandoverStageStatus.COMPLETED;

      const nextRow = await tx.resignationRequest.update({
        where: { id },
        data: {
          ...(category === AssetCategory.NON_IT
            ? {
                adminHandoverStatus: HandoverStageStatus.COMPLETED,
                adminHandoverCompletedAt: new Date(),
                adminHandoverById: actor.id,
                ...(locked.itHandoverStatus === HandoverStageStatus.PENDING
                  ? { itHandoverStatus: HandoverStageStatus.INITIATED }
                  : {}),
              }
            : {
                itHandoverStatus: HandoverStageStatus.COMPLETED,
                itHandoverCompletedAt: new Date(),
                itHandoverById: actor.id,
              }),
          ...(allDone && locked.status !== ResignationStatus.RESIGNED
            ? { status: ResignationStatus.COMPLETED, readyAt: new Date() }
            : {}),
        },
        include: resignationListInclude,
      });
      await tx.resignationAuditEvent.create({
        data: {
          resignationId: id,
          actorId: actor.id,
          action:
            category === AssetCategory.NON_IT
              ? 'ADMIN_HANDOVER_COMPLETED'
              : 'IT_HANDOVER_COMPLETED',
          previousStatus:
            category === AssetCategory.NON_IT
              ? resignation.adminHandoverStatus
              : resignation.itHandoverStatus,
          nextStatus: HandoverStageStatus.COMPLETED,
          ...(exceptionItems.length > 0
            ? {
                note: `Exceptions (${exceptionItems.length}): ${exceptionItems
                  .map((item) => {
                    const asg = byId.get(item.assignmentId)!;
                    return `${asg.asset.assetCode} (${!item.returned ? 'Not returned' : 'Damaged'}): ${item.notes?.trim() ?? ''}`;
                  })
                  .join('; ')}`,
              }
            : {}),
        },
      });
      return nextRow;
    });

    const exceptionSummary =
      exceptionItems.length > 0
        ? ` Exceptions flagged (${exceptionItems.length}): ${exceptionItems
            .slice(0, 3)
            .map((item) => {
              const asg = byId.get(item.assignmentId)!;
              return `${asg.asset.assetCode} (${!item.returned ? 'not returned' : 'damaged'})`;
            })
            .join(', ')}${exceptionItems.length > 3 ? '…' : ''}.`
        : '';

    const adminDone =
      category === AssetCategory.NON_IT
        ? HandoverStageStatus.COMPLETED
        : resignation.adminHandoverStatus;
    const itDone =
      category === AssetCategory.IT
        ? HandoverStageStatus.COMPLETED
        : resignation.itHandoverStatus;
    const allHandoversDone =
      resignation.workHandoverStatus === HandoverStageStatus.COMPLETED &&
      adminDone === HandoverStageStatus.COMPLETED &&
      itDone === HandoverStageStatus.COMPLETED;
    const diIdSet = new Set(audience.diIds);

    const notices: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      resignationRequestId: string;
    }> = audience.allIds
      .filter(
        (userId) =>
          userId !== actor.id &&
          !(
            !allHandoversDone &&
            category === AssetCategory.NON_IT &&
            diIdSet.has(userId)
          ),
      )
      .map((userId) => ({
        userId,
        type:
          category === AssetCategory.NON_IT
            ? NotificationType.RESIGNATION_ADMIN_HANDOVER
            : NotificationType.RESIGNATION_IT_HANDOVER,
        title:
          category === AssetCategory.NON_IT
            ? exceptionItems.length > 0
              ? 'Administration handover completed (with exceptions)'
              : 'Administration handover completed'
            : exceptionItems.length > 0
              ? 'IT handover completed (with exceptions)'
              : 'IT handover completed',
        message: `${formatPersonName(actor)} confirmed asset handover for ${formatPersonName(resignation.user)} (${returnedItems.length} returned${notReturnedItems.length ? `, ${notReturnedItems.length} not returned` : ''}).${exceptionSummary}`,
        resignationRequestId: id,
      }));

    if (allHandoversDone) {
      for (const userId of audience.allIds) {
        if (userId === actor.id) continue;
        notices.push({
          userId,
          type: NotificationType.RESIGNATION_READY,
          title: 'Offboarding ready for HR',
          message: `${formatPersonName(resignation.user)} should visit HR to complete final formalities.`,
          resignationRequestId: id,
        });
      }
    } else if (category === AssetCategory.NON_IT) {
      for (const userId of audience.diIds) {
        if (userId === actor.id) continue;
        notices.push({
          userId,
          type: NotificationType.RESIGNATION_IT_HANDOVER,
          title: 'IT asset handover ready',
          message: `Collect IT assets from ${formatPersonName(resignation.user)}.`,
          resignationRequestId: id,
        });
      }
    }

    const [serialized] = await Promise.all([
      this.serializeResignations([updated]),
      notices.length > 0
        ? this.notifications.createMany(notices, this.prisma, {
            skipEntityCheck: true,
          })
        : Promise.resolve([]),
    ]);
    return serialized[0];
  }

  private async serializeResignations<
    T extends Prisma.ResignationRequestGetPayload<{
      include: typeof resignationListInclude;
    }>,
  >(rows: T[]) {
    if (rows.length === 0) return [];
    const today = colomboDateKey();
    let from = today;
    let to = today;
    for (const row of rows) {
      const lastWorkingDay = row.lastWorkingDay.toISOString().slice(0, 10);
      const deadline = colomboDateKey(row.withdrawalDeadline);
      if (lastWorkingDay > to) to = lastWorkingDay;
      if (deadline > to) to = deadline;
      if (lastWorkingDay < from) from = lastWorkingDay;
    }
    const holidays = await this.holidayKeys(from, to);
    return rows.map((row) => {
      const offDays = this.offDaysFor(row.user);
      const lastWorkingDay = row.lastWorkingDay.toISOString().slice(0, 10);
      const remainingNotice = remainingWorkingDays(
        today,
        lastWorkingDay,
        offDays,
        holidays,
      );
      const remainingWithdrawal =
        row.status === ResignationStatus.WITHDRAWAL_OPEN
          ? remainingWorkingDays(
              today,
              colomboDateKey(row.withdrawalDeadline),
              offDays,
              holidays,
            )
          : 0;
      return {
        ...row,
        lastWorkingDay,
        progressPercent: progressPercent(row),
        remainingNoticeDays: remainingNotice,
        remainingWithdrawalDays: remainingWithdrawal,
        canWithdraw:
          row.status === ResignationStatus.WITHDRAWAL_OPEN &&
          row.withdrawalDeadline.getTime() >= Date.now(),
        noticeStage:
          today >= lastWorkingDay
            ? 'LAST_DAY_REACHED'
            : row.status === 'WITHDRAWN'
              ? 'WITHDRAWN'
              : 'NOTICE_IN_PROGRESS',
      };
    });
  }

  private async writeResignationCalendar(
    tx: Prisma.TransactionClient,
    resignationId: string,
    employee: Prisma.UserGetPayload<{ select: typeof employeeSelect }>,
    lastWorkingDay: string,
    handoverAt: Date,
    audience: string[],
  ) {
    const details = {
      employeeName: formatPersonName(employee),
      employeeId: employee.employeeId,
      department: employee.department?.name ?? null,
      designation: employee.designation,
      submittedAt: new Date().toISOString(),
      lastWorkingDay,
      handoverAt: handoverAt.toISOString(),
      status: ResignationStatus.WITHDRAWAL_OPEN,
    };
    const lastDayStart = colomboDateTime(lastWorkingDay, '08:00');
    const lastDayEnd = colomboDateTime(lastWorkingDay, '17:00');
    const handoverEnd = new Date(handoverAt.getTime() + 60 * 60_000);
    await tx.campusCalendarEvent.createMany({
      data: audience.flatMap((userId) => [
        {
          userId,
          resignationId,
          kind: CampusCalendarEventKind.LAST_WORKING_DAY,
          title: `Last working day · ${formatPersonName(employee)}`,
          details,
          startAt: lastDayStart,
          endAt: lastDayEnd,
        },
        {
          userId,
          resignationId,
          kind: CampusCalendarEventKind.ASSET_HANDOVER,
          title: `Asset handover · ${formatPersonName(employee)}`,
          details,
          startAt: handoverAt,
          endAt: handoverEnd,
        },
      ]),
    });
  }

  private async resignationAudienceWithRoles(
    employee: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    },
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const ids = new Set<string>([employee.id]);
    if (employee.supervisorId) ids.add(employee.supervisorId);
    const orClauses: Prisma.UserWhereInput[] = [
      { role: { in: [Role.HR, Role.DI, Role.ADMIN_LOGISTICS, Role.COO] } },
    ];
    if (employee.departmentId) {
      orClauses.push({
        departmentId: employee.departmentId,
        role: Role.HOD,
      });
    }
    const staff = await db.user.findMany({
      where: {
        status: { notIn: INACTIVE_STATUSES },
        OR: orClauses,
      },
      select: { id: true, role: true },
    });
    const adminIds: string[] = [];
    const diIds: string[] = [];
    for (const user of staff) {
      ids.add(user.id);
      if (user.role === Role.ADMIN_LOGISTICS) adminIds.push(user.id);
      if (user.role === Role.DI) diIds.push(user.id);
    }
    return { allIds: [...ids], adminIds, diIds };
  }

  private async resignationAudience(
    employee: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    },
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const { allIds } = await this.resignationAudienceWithRoles(employee, db);
    return allIds;
  }

  private resignationScope(
    actor: { id: string; role: Role; departmentId: string | null },
    role: Role,
  ): Prisma.ResignationRequestWhereInput {
    if (
      role === Role.HR ||
      role === Role.DI ||
      role === Role.ADMIN_LOGISTICS ||
      role === Role.COO
    ) {
      return { status: { not: ResignationStatus.WITHDRAWN } };
    }
    if (role === Role.HOD || role === Role.EMPLOYEE) {
      return {
        OR: [
          { userId: actor.id },
          { user: { supervisorId: actor.id } },
          ...(actor.departmentId && role === Role.HOD
            ? [{ user: { departmentId: actor.departmentId } }]
            : []),
        ],
      };
    }
    return { userId: actor.id };
  }

  private assertCanView(
    actor: { id: string; role: Role; departmentId: string | null },
    role: Role,
    employee: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    },
  ) {
    if (actor.id === employee.id) return;
    if (
      role === Role.HR ||
      role === Role.DI ||
      role === Role.ADMIN_LOGISTICS ||
      role === Role.COO
    )
      return;
    if (employee.supervisorId === actor.id) return;
    if (
      role === Role.HOD &&
      actor.departmentId &&
      actor.departmentId === employee.departmentId
    ) {
      return;
    }
    throw new ForbiddenException('You cannot view this resignation');
  }

  private async requireActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        email: true,
        status: true,
        staffType: true,
        departmentId: true,
        isSystemAdmin: true,
        ...personNameSelect,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (INACTIVE_STATUSES.includes(user.status)) {
      throw new ForbiddenException('This account is inactive');
    }
    return user;
  }

  private async requireActiveStaff(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: employeeSelect,
    });
    if (!user) throw new NotFoundException('User not found');
    if (INACTIVE_STATUSES.includes(user.status)) {
      throw new ForbiddenException('This account is inactive');
    }
    return user;
  }

  private async resolveHrManager() {
    const named = await this.prisma.user.findFirst({
      where: {
        email: { equals: HR_MANAGER_EMAIL, mode: 'insensitive' },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: { id: true, email: true },
    });
    if (named) return named;
    const hr = await this.prisma.user.findFirst({
      where: { role: Role.HR, status: { notIn: INACTIVE_STATUSES } },
      select: { id: true, email: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!hr)
      throw new BadRequestException('No HR manager account is available');
    return hr;
  }

  private async resolveHrAdmin() {
    return this.prisma.user.findFirst({
      where: {
        email: { equals: HR_ADMIN_EMAIL, mode: 'insensitive' },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: { id: true, email: true },
    });
  }

  /** Existing meetings were stored only for the employee and Sheran. Copy them onto the HR admin calendar once per server run. */
  private async ensureHrAdminMeetingCalendar(actorUserId: string) {
    if (this.hrAdminCalendarSynced) return;
    const admin = await this.resolveHrAdmin();
    if (!admin || admin.id !== actorUserId) return;
    const missing = await this.prisma.hrMeetingRequest.findMany({
      where: {
        cancelledAt: null,
        calendarEvents: { none: { userId: admin.id } },
      },
      select: {
        id: true,
        bookingId: true,
        meetingAt: true,
        meetingEndAt: true,
        reason: true,
        location: true,
        user: {
          select: {
            employeeId: true,
            firstName: true,
            lastName: true,
            fullName: true,
          },
        },
      },
      take: 100,
    });
    if (missing.length === 0) {
      this.hrAdminCalendarSynced = true;
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.campusCalendarEvent.createMany({
        data: missing.map((meeting) => ({
          userId: admin.id,
          meetingId: meeting.id,
          bookingId: meeting.bookingId,
          kind: CampusCalendarEventKind.HR_MEETING,
          title: `HR meeting · ${formatPersonName(meeting.user)}`,
          details: {
            employeeName: formatPersonName(meeting.user),
            employeeId: meeting.user.employeeId,
            reason: meeting.reason,
            location: meeting.location,
            bookingId: meeting.bookingId,
          },
          startAt: meeting.meetingAt,
          endAt:
            meeting.meetingEndAt ??
            new Date(
              meeting.meetingAt.getTime() + MEETING_DURATION_MINUTES * 60_000,
            ),
        })),
      });
      const bookingIds = missing
        .map((meeting) => meeting.bookingId)
        .filter((id): id is string => Boolean(id));
      if (bookingIds.length === 0) return;
      await tx.bookingBookedFor.createMany({
        data: bookingIds.map((bookingId) => ({
          bookingId,
          userId: admin.id,
        })),
        skipDuplicates: true,
      });
    });
  }

  private async roleUserIds(role: Role) {
    const rows = await this.prisma.user.findMany({
      where: { role, status: { notIn: INACTIVE_STATUSES } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async officerIds() {
    const rows = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.HR, Role.DI, Role.ADMIN_LOGISTICS, Role.COO] },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async audiencesFor(
    employees: Array<{
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    }>,
    officers: string[],
  ) {
    const departmentIds = [
      ...new Set(
        employees
          .map((row) => row.departmentId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const hods = departmentIds.length
      ? await this.prisma.user.findMany({
          where: {
            departmentId: { in: departmentIds },
            role: Role.HOD,
            status: { notIn: INACTIVE_STATUSES },
          },
          select: { id: true, departmentId: true },
        })
      : [];
    const hodByDepartment = new Map(
      hods
        .filter((row) => row.departmentId)
        .map((row) => [row.departmentId as string, row.id]),
    );
    const audiences = new Map<string, string[]>();
    for (const employee of employees) {
      const ids = new Set<string>([employee.id, ...officers]);
      if (employee.supervisorId) ids.add(employee.supervisorId);
      const hodId = employee.departmentId
        ? hodByDepartment.get(employee.departmentId)
        : undefined;
      if (hodId) ids.add(hodId);
      audiences.set(employee.id, [...ids]);
    }
    return audiences;
  }

  private offDaysFor(user: {
    shift: { offDays: number[] } | null;
    workSchedules: Array<{ dayOfWeek: number; isWorking: boolean }>;
  }) {
    if (user.workSchedules.length) {
      return user.workSchedules
        .filter((row) => !row.isWorking)
        .map((row) => row.dayOfWeek);
    }
    return user.shift?.offDays?.length ? user.shift.offDays : [6, 7];
  }

  private async stockDepartmentId(
    db: Prisma.TransactionClient,
    category: AssetCategory,
  ) {
    const code = category === AssetCategory.IT ? 'DI' : 'ADM-LOG';
    const nameMatch =
      category === AssetCategory.IT ? 'Digital Infrastructure' : 'Admin';
    const dept = await db.department.findFirst({
      where: {
        OR: [{ code }, { name: { contains: nameMatch, mode: 'insensitive' } }],
      },
      select: { id: true },
    });
    return dept?.id ?? null;
  }

  private async holidayKeys(
    from: string,
    to: string,
    staffType?: StaffType | null,
  ) {
    const rows = await this.prisma.managedHoliday.findMany({
      where: {
        date: { gte: dateOnlyUtc(from), lte: dateOnlyUtc(to) },
        type: { not: ManagedHolidayType.EVENT },
        ...(staffType
          ? { audience: { in: holidayAudiencesForStaffType(staffType) } }
          : {}),
      },
      select: { date: true },
    });
    const keys = new Set(
      rows.map((row) => row.date.toISOString().slice(0, 10)),
    );
    const cursor = dateOnlyUtc(from);
    const limit = dateOnlyUtc(to);
    let guard = 0;
    while (cursor <= limit && guard < 400) {
      if (isStatutoryHoliday(cursor)) {
        keys.add(cursor.toISOString().slice(0, 10));
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
    return keys;
  }
}

function labelRequestType(type: StaffRequestType) {
  if (type === StaffRequestType.SERVICE_LETTER) return 'service letter';
  if (type === StaffRequestType.SERVICE_CONFIRMATION)
    return 'service confirmation';
  if (type === StaffRequestType.SALARY_CONFIRMATION)
    return 'salary confirmation';
  return 'custom';
}

function groupStaffRequestsByEmployee<
  T extends {
    userId: string;
    user: Prisma.UserGetPayload<{ select: typeof listPersonSelect }>;
  },
>(rows: T[]) {
  const groups = new Map<
    string,
    {
      user: T['user'];
      requests: Array<Omit<T, 'user'>>;
    }
  >();
  for (const row of rows) {
    const { user, ...request } = row;
    const existing = groups.get(row.userId);
    if (existing) {
      existing.requests.push(request);
      continue;
    }
    groups.set(row.userId, { user, requests: [request] });
  }
  return [...groups.values()];
}

function clockFromMinutes(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function colomboClock(value: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(value);
}
