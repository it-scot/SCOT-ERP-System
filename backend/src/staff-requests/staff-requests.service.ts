import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetMovementType,
  AssetStatus,
  BookingReasonType,
  BookingStatus,
  BookingType,
  CampusCalendarEventKind,
  EmploymentStatus,
  HandoverStageStatus,
  NotificationType,
  Prisma,
  ResignationStatus,
  Role,
  StaffRequestStatus,
  StaffRequestType,
} from '@prisma/client';
import { formatPersonName, personNameSelect } from '../common/person-name';
import { assertUpload, withDocumentDataUrlMime } from '../files/file-policy';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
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
    const [requests, resignation] = await Promise.all([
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
    ]);
    const serialized = resignation
      ? (await this.serializeResignations([resignation]))[0]
      : null;
    return { requests, resignation: serialized };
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

  async listStaffRequests(actorUserId: string, actorRole?: Role) {
    const actor = await this.requireActor(actorUserId);
    if (actor.role !== Role.HR && actorRole !== Role.HR) {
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
    const actor = await this.requireActor(dto.actorUserId);
    if (actor.role !== Role.HR && dto.actorRole !== Role.HR) {
      throw new ForbiddenException('Only HR can upload request documents');
    }
    const request = await this.prisma.staffRequest.findUnique({
      where: { id },
      select: { id: true, userId: true, type: true, subject: true, status: true },
    });
    if (!request) throw new NotFoundException('Request not found');

    const limits = await this.settings.get();
    const fileName = dto.fileName.trim();
    const fileUrl = withDocumentDataUrlMime(dto.fileUrl.trim(), fileName);
    await assertUpload({
      kind: 'document',
      fileName,
      dataUrl: fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    const created = await this.prisma.staffRequestDocument.create({
      data: {
        requestId: request.id,
        userId: request.userId,
        uploadedById: actor.id,
        fileName,
        fileUrl,
      },
      select: staffRequestDocumentMeta,
    });

    await this.notifications.create({
      userId: request.userId,
      type: NotificationType.STAFF_REQUEST_COMPLETED,
      title: 'Request document ready',
      message: `HR uploaded ${fileName} for your ${labelRequestType(request.type)} request.`,
      staffRequestId: request.id,
    });
    return created;
  }

  async listStaffRequestFiles(
    actorUserId: string,
    actorRole: Role | undefined,
    userId?: string,
  ) {
    const actor = await this.requireActor(actorUserId);
    const targetUserId = userId?.trim() || actorUserId;
    const role = actorRole ?? actor.role;
    if (targetUserId !== actor.id && role !== Role.HR && actor.role !== Role.HR) {
      throw new ForbiddenException('You can only view your own request documents');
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

  async getStaffRequestFile(id: string, actorUserId: string, actorRole?: Role) {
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
    const role = actorRole ?? actor.role;
    if (file.userId !== actor.id && role !== Role.HR && actor.role !== Role.HR) {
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
    if (!timePattern.test(dto.meetingTime) || !timePattern.test(dto.meetingEndTime)) {
      throw new BadRequestException('Choose a valid meeting start and end time');
    }
    const meetingHour = Number(dto.meetingTime.slice(0, 2));
    if (meetingHour < 8 || meetingHour >= 18) {
      throw new BadRequestException(
        'HR meetings must start between 08:00 and 18:00',
      );
    }
    if (dto.meetingEndTime <= dto.meetingTime) {
      throw new BadRequestException('Meeting end time must be after the start time');
    }
    if (dto.meetingEndTime > '18:00') {
      throw new BadRequestException('HR meetings must end by 18:00');
    }
    const start = colomboDateTime(
      dto.meetingDate.slice(0, 10),
      dto.meetingTime,
    );
    const end = colomboDateTime(
      dto.meetingDate.slice(0, 10),
      dto.meetingEndTime,
    );
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Choose a future meeting date and time');
    }
    const [employee, hrUser, hrAdmin, classroom] = await Promise.all([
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
    ]);
    if (!classroom) {
      throw new BadRequestException(
        'Boardroom is not available in the classroom catalog',
      );
    }
    const attendeeIds = [
      ...new Set(
        [employee.id, hrUser.id, hrAdmin?.id].filter(
          (id): id is string => Boolean(id),
        ),
      ),
    ];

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
          reason: 'HR resignation discussion',
          specialNote: dto.reason.trim(),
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
    await this.requireActor(actorUserId);
    const day = date.slice(0, 10);
    const classroom = await this.prisma.classroom.findFirst({
      where: {
        name: { equals: BOARDROOM_NAME, mode: 'insensitive' },
        isActive: true,
      },
      select: { id: true, name: true },
    });
    if (!classroom) {
      throw new BadRequestException(
        'Boardroom is not available in the classroom catalog',
      );
    }
    const start = colomboDateTime(day, '08:00');
    const end = colomboDateTime(day, '18:00');
    const bookedRows = await this.prisma.booking.findMany({
      where: {
        classroomId: classroom.id,
        status: BookingStatus.CONFIRMED,
        startDateTime: { lt: end },
        endDateTime: { gt: start },
      },
      select: { startDateTime: true, endDateTime: true },
      orderBy: { startDateTime: 'asc' },
      take: 50,
    });
    const booked = bookedRows.map((row) => ({
      start: colomboClock(row.startDateTime),
      end: colomboClock(row.endDateTime),
    }));
    const slots: Array<{ start: string; end: string; available: boolean }> = [];
    for (let minutes = 8 * 60; minutes < 18 * 60; minutes += 30) {
      const slotStart = clockFromMinutes(minutes);
      const slotEnd = clockFromMinutes(minutes + 30);
      const slotStartAt = colomboDateTime(day, slotStart);
      const available =
        slotStartAt.getTime() > Date.now() &&
        !bookedRows.some(
          (row) =>
            row.startDateTime < colomboDateTime(day, slotEnd) &&
            row.endDateTime > slotStartAt,
        );
      slots.push({ start: slotStart, end: slotEnd, available });
    }
    return { date: day, location: classroom.name, booked, slots };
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
    await this.notifications.createMany(
      recipients
        .filter((id) => id !== employee.id)
        .map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_SUBMITTED,
          title: 'Resignation submitted',
          message: `${formatPersonName(employee)} submitted a resignation. Last working day ${lastWorkingDay}.`,
          resignationRequestId: created.id,
        })),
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
    await this.notifications.createMany(
      recipients.map((userId) => ({
        userId,
        type: NotificationType.RESIGNATION_WITHDRAWN,
        title: 'Resignation withdrawn',
        message: `${formatPersonName(resignation.user)} withdrew the resignation. Reason: ${dto.reason.trim()}`,
        resignationRequestId: id,
      })),
    );
    return { ok: true };
  }

  async listResignations(actorUserId: string, actorRole?: Role) {
    const actor = await this.requireActor(actorUserId);
    const role = actorRole ?? actor.role;
    const where = await this.resignationScope(actor, role);
    const rows = await this.prisma.resignationRequest.findMany({
      where,
      include: resignationListInclude,
      orderBy: { submittedAt: 'desc' },
      take: 100,
    });
    return this.serializeResignations(rows);
  }

  async getResignation(id: string, actorUserId: string, actorRole?: Role) {
    const actor = await this.requireActor(actorUserId);
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      include: resignationDetailInclude,
    });
    if (!resignation) throw new NotFoundException('Resignation not found');
    await this.assertCanView(actor, actorRole ?? actor.role, resignation.user);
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
        notes: true,
        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            type: true,
            brand: true,
            model: true,
            category: true,
            status: true,
          },
        },
      },
      orderBy: { assignedAt: 'asc' },
    });
    return assignments.map((row) => ({
      assignmentId: row.id,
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
    const [open, ready, officers] = await Promise.all([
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
      this.officerIds(),
    ]);

    if (open.length > 0) {
      const audiences = await this.audiencesFor(
        open.map((row) => row.user),
        officers,
      );
      await this.prisma.$transaction(async (tx) => {
        await tx.resignationRequest.updateMany({
          where: {
            id: { in: open.map((row) => row.id) },
            status: ResignationStatus.WITHDRAWAL_OPEN,
          },
          data: { status: ResignationStatus.CONFIRMED, confirmedAt: now },
        });
        await tx.resignationAuditEvent.createMany({
          data: open.map((row) => ({
            resignationId: row.id,
            actorId: row.userId,
            action: 'WITHDRAWAL_EXPIRED',
            previousStatus: ResignationStatus.WITHDRAWAL_OPEN,
            nextStatus: ResignationStatus.CONFIRMED,
          })),
        });
      });
      await this.notifications.createMany(
        open.flatMap((row) =>
          (audiences.get(row.userId) ?? []).map((userId) => ({
            userId,
            type: NotificationType.RESIGNATION_CONFIRMED,
            title: 'Resignation confirmed',
            message: `${formatPersonName(row.user)} entered the permanent offboarding workflow.`,
            resignationRequestId: row.id,
          })),
        ),
      );
    }

    const due = ready.filter((row) => {
      return (
        resignedAtAfterLastWorkingDay(row.lastWorkingDay).getTime() <=
        now.getTime()
      );
    });

    if (due.length > 0) {
      const audiences = await this.audiencesFor(
        due.map((row) => row.user),
        officers,
      );
      await this.prisma.$transaction(async (tx) => {
        await tx.user.updateMany({
          where: { id: { in: due.map((row) => row.userId) } },
          data: { status: EmploymentStatus.RESIGNED, resignedAt: now },
        });
        await tx.resignationRequest.updateMany({
          where: { id: { in: due.map((row) => row.id) } },
          data: { status: ResignationStatus.RESIGNED, resignedAppliedAt: now },
        });
        await tx.resignationAuditEvent.createMany({
          data: due.map((row) => ({
            resignationId: row.id,
            actorId: row.userId,
            action: 'MARKED_RESIGNED',
            previousStatus: row.status,
            nextStatus: ResignationStatus.RESIGNED,
          })),
        });
      });
      await this.notifications.createMany(
        due.flatMap((row) =>
          (audiences.get(row.userId) ?? []).map((userId) => ({
            userId,
            type: NotificationType.RESIGNATION_COMPLETED,
            title: 'Employee marked resigned',
            message: `${formatPersonName(row.user)} is now marked Resigned.`,
            resignationRequestId: row.id,
          })),
        ),
      );
    }
  }

  private async updateWorkHandover(
    id: string,
    dto: HandoverActionDto,
    next: 'INITIATED' | 'COMPLETED',
  ) {
    const actor = await this.requireActor(dto.actorUserId);
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      include: { user: { select: employeeSelect } },
    });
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

    await this.prisma.$transaction(async (tx) => {
      await tx.resignationRequest.update({
        where: { id },
        data:
          next === 'INITIATED'
            ? {
                workHandoverStatus: HandoverStageStatus.INITIATED,
                workHandoverInitiatedAt: new Date(),
                workHandoverInitiatedById: actor.id,
                ...(resignation.adminHandoverStatus === HandoverStageStatus.PENDING
                  ? { adminHandoverStatus: HandoverStageStatus.INITIATED }
                  : {}),
              }
            : {
                workHandoverStatus: HandoverStageStatus.COMPLETED,
                workHandoverCompletedAt: new Date(),
                workHandoverCompletedById: actor.id,
                ...(resignation.adminHandoverStatus ===
                  HandoverStageStatus.COMPLETED &&
                resignation.itHandoverStatus === HandoverStageStatus.COMPLETED &&
                resignation.status !== ResignationStatus.RESIGNED
                  ? {
                      status: ResignationStatus.COMPLETED,
                      readyAt: new Date(),
                    }
                  : {}),
              },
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
    });

    const recipients = await this.resignationAudience(resignation.user);
    await this.notifications.createMany(
      recipients.map((userId) => ({
        userId,
        type: NotificationType.RESIGNATION_WORK_HANDOVER,
        title:
          next === 'INITIATED'
            ? 'Work handover started'
            : 'Work handover completed',
        message: `${formatPersonName(actor)} ${next === 'INITIATED' ? 'started' : 'completed'} work handover for ${formatPersonName(resignation.user)}.`,
        resignationRequestId: id,
      })),
    );
    if (next === 'INITIATED') {
      const adminIds = await this.roleUserIds(Role.ADMIN_LOGISTICS);
      await this.notifications.createMany(
        adminIds.map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_ADMIN_HANDOVER,
          title: 'Administration asset handover ready',
          message: `Collect Non-IT assets from ${formatPersonName(resignation.user)}.`,
          resignationRequestId: id,
        })),
      );
    }
    return this.getResignation(id, actor.id, actor.role);
  }

  private async confirmAssetHandover(
    id: string,
    dto: ConfirmAssetHandoverDto,
    category: AssetCategory,
    requiredRole: Role,
  ) {
    const actor = await this.requireActor(dto.actorUserId);
    if (actor.role !== requiredRole) {
      throw new ForbiddenException('You cannot confirm this handover stage');
    }
    const resignation = await this.prisma.resignationRequest.findUnique({
      where: { id },
      include: { user: { select: employeeSelect } },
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
      resignation.itHandoverStatus === HandoverStageStatus.COMPLETED
    ) {
      throw new ConflictException('IT handover is already completed');
    }

    const assignments = await this.prisma.assetAssignment.findMany({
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
          },
        },
      },
    });
    const byId = new Map(assignments.map((row) => [row.id, row]));
    for (const item of dto.items) {
      if (!byId.has(item.assignmentId)) {
        throw new BadRequestException(
          'One or more assets are no longer assigned to this employee',
        );
      }
    }
    if (assignments.length > 0 && dto.items.length !== assignments.length) {
      throw new BadRequestException(
        'Confirm every assigned asset before submitting',
      );
    }
    if (dto.items.some((item) => !item.returned)) {
      throw new BadRequestException(
        'Every listed asset must be marked returned',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const confirmedAt = new Date();
      if (dto.items.length > 0) {
        await tx.resignationHandoverItem.createMany({
          data: dto.items.map((item) => {
            const assignment = byId.get(item.assignmentId)!;
            return {
              resignationId: id,
              assignmentId: assignment.id,
              assetId: assignment.assetId,
              category,
              assetCode: assignment.asset.assetCode,
              assetName: assignment.asset.name,
              returned: true,
              notes: item.notes?.trim() || null,
              confirmedAt,
            };
          }),
          skipDuplicates: true,
        });
        await tx.assetAssignment.updateMany({
          where: {
            id: { in: assignments.map((row) => row.id) },
            returnedAt: null,
          },
          data: { returnedAt: confirmedAt },
        });
        const assetIds = [...new Set(assignments.map((row) => row.assetId))];
        const stillActive = await tx.assetAssignment.findMany({
          where: { assetId: { in: assetIds }, returnedAt: null },
          select: { assetId: true },
        });
        const stillAssigned = new Set(stillActive.map((row) => row.assetId));
        const freed = assignments.filter(
          (row) =>
            !stillAssigned.has(row.assetId) &&
            row.asset.status !== AssetStatus.RETIRED &&
            row.asset.status !== AssetStatus.UNDER_REPAIR,
        );
        if (freed.length > 0) {
          await tx.asset.updateMany({
            where: {
              id: { in: [...new Set(freed.map((row) => row.assetId))] },
            },
            data: { status: AssetStatus.AVAILABLE },
          });
        }
        await tx.assetMovement.createMany({
          data: assignments.map((assignment) => ({
            assetId: assignment.assetId,
            type: AssetMovementType.RETURNED,
            description: `Returned ${assignment.asset.assetCode} during offboarding`,
            actorId: actor.id,
          })),
        });
      }

      const adminDone =
        category === AssetCategory.NON_IT
          ? HandoverStageStatus.COMPLETED
          : resignation.adminHandoverStatus;
      const itDone =
        category === AssetCategory.IT
          ? HandoverStageStatus.COMPLETED
          : resignation.itHandoverStatus;
      const allDone =
        resignation.workHandoverStatus === HandoverStageStatus.COMPLETED &&
        adminDone === HandoverStageStatus.COMPLETED &&
        itDone === HandoverStageStatus.COMPLETED;

      await tx.resignationRequest.update({
        where: { id },
        data: {
          ...(category === AssetCategory.NON_IT
            ? {
                adminHandoverStatus: HandoverStageStatus.COMPLETED,
                adminHandoverCompletedAt: new Date(),
                adminHandoverById: actor.id,
                ...(resignation.itHandoverStatus === HandoverStageStatus.PENDING
                  ? { itHandoverStatus: HandoverStageStatus.INITIATED }
                  : {}),
              }
            : {
                itHandoverStatus: HandoverStageStatus.COMPLETED,
                itHandoverCompletedAt: new Date(),
                itHandoverById: actor.id,
              }),
          ...(allDone && resignation.status !== ResignationStatus.RESIGNED
            ? { status: ResignationStatus.COMPLETED, readyAt: new Date() }
            : {}),
        },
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
        },
      });
    });

    const recipients = await this.resignationAudience(resignation.user);
    await this.notifications.createMany(
      recipients.map((userId) => ({
        userId,
        type:
          category === AssetCategory.NON_IT
            ? NotificationType.RESIGNATION_ADMIN_HANDOVER
            : NotificationType.RESIGNATION_IT_HANDOVER,
        title:
          category === AssetCategory.NON_IT
            ? 'Administration handover completed'
            : 'IT handover completed',
        message: `${formatPersonName(actor)} confirmed asset handover for ${formatPersonName(resignation.user)}.`,
        resignationRequestId: id,
      })),
    );

    const adminDone =
      category === AssetCategory.NON_IT
        ? HandoverStageStatus.COMPLETED
        : resignation.adminHandoverStatus;
    const itDone =
      category === AssetCategory.IT
        ? HandoverStageStatus.COMPLETED
        : resignation.itHandoverStatus;
    if (
      resignation.workHandoverStatus === HandoverStageStatus.COMPLETED &&
      adminDone === HandoverStageStatus.COMPLETED &&
      itDone === HandoverStageStatus.COMPLETED
    ) {
      await this.notifications.createMany(
        recipients.map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_READY,
          title: 'Offboarding ready for HR',
          message: `${formatPersonName(resignation.user)} should visit HR to complete final formalities.`,
          resignationRequestId: id,
        })),
      );
    } else if (category === AssetCategory.NON_IT) {
      const diIds = await this.roleUserIds(Role.DI);
      await this.notifications.createMany(
        diIds.map((userId) => ({
          userId,
          type: NotificationType.RESIGNATION_IT_HANDOVER,
          title: 'IT asset handover ready',
          message: `Collect IT assets from ${formatPersonName(resignation.user)}.`,
          resignationRequestId: id,
        })),
      );
    }

    return this.getResignation(id, actor.id, actor.role);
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

  private async resignationAudience(
    employee: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    },
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const ids = new Set<string>([employee.id]);
    if (employee.supervisorId) ids.add(employee.supervisorId);
    if (employee.departmentId) {
      const hod = await db.user.findFirst({
        where: {
          departmentId: employee.departmentId,
          role: Role.HOD,
          status: { notIn: INACTIVE_STATUSES },
        },
        select: { id: true },
      });
      if (hod) ids.add(hod.id);
    }
    const officers = await db.user.findMany({
      where: {
        role: { in: [Role.HR, Role.DI, Role.ADMIN_LOGISTICS] },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: { id: true },
    });
    for (const officer of officers) ids.add(officer.id);
    return [...ids];
  }

  private async resignationScope(
    actor: { id: string; role: Role; departmentId: string | null },
    role: Role,
  ): Promise<Prisma.ResignationRequestWhereInput> {
    if (role === Role.HR || role === Role.DI || role === Role.ADMIN_LOGISTICS) {
      return { status: { not: ResignationStatus.WITHDRAWN } };
    }
    if (role === Role.HOD || role === Role.COO || role === Role.EMPLOYEE) {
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

  private async assertCanView(
    actor: { id: string; role: Role; departmentId: string | null },
    role: Role,
    employee: {
      id: string;
      supervisorId: string | null;
      departmentId: string | null;
    },
  ) {
    if (actor.id === employee.id) return;
    if (role === Role.HR || role === Role.DI || role === Role.ADMIN_LOGISTICS)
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
        status: true,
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

  /** Existing meetings were stored only for the employee and Sheran. Copy them onto the HR admin calendar. */
  private async ensureHrAdminMeetingCalendar(actorUserId: string) {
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
    if (missing.length === 0) return;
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
        role: { in: [Role.HR, Role.DI, Role.ADMIN_LOGISTICS] },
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

  private async holidayKeys(from: string, to: string) {
    const rows = await this.prisma.managedHoliday.findMany({
      where: {
        date: { gte: dateOnlyUtc(from), lte: dateOnlyUtc(to) },
      },
      select: { date: true },
    });
    return new Set(rows.map((row) => row.date.toISOString().slice(0, 10)));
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
