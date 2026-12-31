import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AnnualLeaveSubmissionStatus,
  AssetCategory,
  AssetStatus,
  BookingReasonType,
  BookingStatus,
  BookingType,
  EmploymentStatus,
  HolidayAudience,
  LeaveStatus,
  NotificationType,
  Prisma,
  ProjectorReasonType,
  RecurrenceRule,
  Role,
} from '@prisma/client';
import { activeResignationLastDays } from '../common/exit-cleanup';
import { enumerateColomboDateKeys } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { isSystemAdminRole } from '../common/system-admins';
import { HolidaysService } from '../holidays/holidays.service';
import { findStatutoryHoliday } from '../hr/holidays';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BookingSlot,
  colomboDayBounds,
  colomboToday,
  expandSlots,
  formatColombo,
  parseBookingRange,
  peakConcurrentQuantity,
  siblingOverlapCount,
} from './booking-rules';
import { AddLinkedFacilitiesDto } from './dto/add-linked-facilities.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { SaveFacilityLinkDto } from './dto/save-facility-link.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { SaveBuildingDto } from './dto/save-building.dto';
import { SaveClassroomDto } from './dto/save-classroom.dto';
import { FindBookingsQueryDto } from './dto/find-bookings-query.dto';
import { FindPublicBookingsQueryDto } from './dto/find-public-bookings-query.dto';
import { FindMyBookingsQueryDto } from './dto/find-my-bookings-query.dto';
import {
  DEFAULT_CLASSROOM_LEAD_TIME_HOURS,
  PROJECTOR_FACILITY_NAME,
} from './facility-catalog';

const CLASSROOM_MANAGERS = new Set<Role>([Role.DI, Role.ADMIN_LOGISTICS]);

const classroomSelect = {
  id: true,
  name: true,
  seats: true,
  maxSeats: true,
  location: true,
  isActive: true,
  builtInFacilities: {
    select: {
      id: true,
      name: true,
      category: true,
      leadTimeHours: true,
      isActive: true,
    },
    orderBy: { name: 'asc' as const },
  },
} as const;

const buildingSelect = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
} as const;

const facilitySelect = {
  id: true,
  name: true,
  availableQuantity: true,
  assetType: true,
  leadTimeHours: true,
  isActive: true,
  category: true,
} as const;

type FacilityUnitsSource = {
  category: AssetCategory;
  assetType: string | null;
  availableQuantity: number;
};

const bookingInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      role: true,
      department: { select: { id: true, name: true } },
    },
  },
  classroom: {
    select: {
      id: true,
      name: true,
      location: true,
      seats: true,
      maxSeats: true,
      builtInFacilities: {
        select: {
          id: true,
          name: true,
          category: true,
          leadTimeHours: true,
          isActive: true,
        },
        orderBy: { name: 'asc' as const },
      },
    },
  },
  facilityType: {
    select: {
      id: true,
      name: true,
      category: true,
      leadTimeHours: true,
    },
  },
  linkedFacilities: {
    select: {
      id: true,
      status: true,
      quantity: true,
      facilityType: { select: { id: true, name: true } },
    },
    orderBy: { facilityType: { name: 'asc' as const } },
  },
  linkedClassroomBooking: {
    select: {
      id: true,
      classroom: { select: { id: true, name: true, location: true } },
      department: { select: { id: true, name: true } },
      bookedFor: {
        select: {
          user: {
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: { user: { fullName: 'asc' as const } },
      },
    },
  },
  department: { select: { id: true, name: true } },
  bookedFor: {
    select: {
      user: {
        select: {
          id: true,
          fullName: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: { user: { fullName: 'asc' as const } },
  },
} satisfies Prisma.BookingInclude;

const BLOCKED_BOOKER_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

function classroomHasProjector(facilities: Array<{ name: string }>): boolean {
  return facilities.some(
    (facility) => facility.name === PROJECTOR_FACILITY_NAME,
  );
}

function withBookingDepartment<
  T extends {
    department: { id: string; name: string } | null;
    user: { department?: { id: string; name: string } | null };
  },
>(row: T): T {
  if (row.department || !row.user.department) return row;
  return { ...row, department: row.user.department };
}

const REASON_LABELS: Record<BookingReasonType, string> = {
  CLASS_CONDUCTION: 'Class Conduction',
  LECTURE_CONDUCTION: 'Lecture Conduction',
  EXAM_CONDUCTION: 'Exam Conduction',
  INTERVIEW_CONDUCTION: 'Interview Conduction',
  CLEARANCE: 'Clearance',
  OTHER: 'Other',
};

/** The chosen reason, or the typed text for Other and for older bookings that only have text. */
function publicReasonText(type: BookingReasonType | null): string | null {
  if (!type) return null;
  return REASON_LABELS[type];
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidays: HolidaysService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  /**
   * Facility catalog. `availableQuantity` is the live number of units that can be booked:
   * AVAILABLE assets of the linked Asset type (excluding active onboarding holds), or the stored quantity when no type is linked.
   */
  async listFacilities() {
    const [facilities, counts] = await Promise.all([
      this.prisma.facilityType.findMany({
        select: facilitySelect,
        orderBy: { name: 'asc' },
      }),
      this.prisma.asset.groupBy({
        by: ['category', 'type'],
        where: {
          status: AssetStatus.AVAILABLE,
          onboardingHolds: { none: { releasedAt: null, convertedAt: null } },
        },
        _count: { _all: true },
      }),
    ]);
    const byType = new Map(
      counts.map((row) => [`${row.category}:${row.type}`, row._count._all]),
    );
    return facilities.map((facility) => ({
      ...facility,
      availableQuantity: facility.assetType
        ? (byType.get(`${facility.category}:${facility.assetType}`) ?? 0)
        : facility.availableQuantity,
    }));
  }

  /** DI only. Links a facility to an Asset type (or clears the link). Never touches assets. */
  async saveFacilityLink(id: string, dto: SaveFacilityLinkDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException(
        'Only DI can link a facility to an asset type',
      );
    }
    const facility = await this.prisma.facilityType.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!facility) {
      throw new NotFoundException('Facility not found');
    }
    await this.prisma.facilityType.update({
      where: { id },
      data: { assetType: dto.assetType?.trim() || null },
    });
    const facilities = await this.listFacilities();
    return facilities.find((item) => item.id === id);
  }

  /** Units that can be booked right now for this facility. */
  private async unitsAvailable(
    db: Prisma.TransactionClient,
    facility: FacilityUnitsSource,
  ) {
    if (!facility.assetType) return facility.availableQuantity;
    return db.asset.count({
      where: {
        category: facility.category,
        type: facility.assetType,
        status: AssetStatus.AVAILABLE,
        onboardingHolds: { none: { releasedAt: null, convertedAt: null } },
      },
    });
  }

  /** Peak units of a facility simultaneously reserved by confirmed bookings overlapping the slot. */
  private async unitsTaken(
    db: Prisma.TransactionClient,
    facilityTypeId: string,
    slot: BookingSlot,
  ) {
    const rows = await db.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        facilityTypeId,
        startDateTime: { lt: slot.end },
        endDateTime: { gt: slot.start },
      },
      select: { startDateTime: true, endDateTime: true, quantity: true },
    });
    return peakConcurrentQuantity(
      slot,
      rows.map((row) => ({
        start: row.startDateTime,
        end: row.endDateTime,
        quantity: row.quantity,
      })),
    );
  }

  listClassrooms() {
    return this.prisma.classroom.findMany({
      select: classroomSelect,
      orderBy: [{ location: 'asc' }, { name: 'asc' }],
    });
  }

  listBuildings() {
    return this.prisma.building.findMany({
      select: buildingSelect,
      orderBy: { name: 'asc' },
    });
  }

  async createBuilding(dto: SaveBuildingDto) {
    this.assertClassroomManager(dto.actorRole);
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Building name is required');
    }
    try {
      return await this.prisma.building.create({
        data: { name },
        select: buildingSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('That building already exists');
      }
      throw error;
    }
  }

  async updateBuilding(id: string, dto: SaveBuildingDto) {
    this.assertClassroomManager(dto.actorRole);
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Building name is required');
    }
    const existing = await this.prisma.building.findUnique({
      where: { id },
      select: buildingSelect,
    });
    if (!existing) {
      throw new NotFoundException('Building not found');
    }
    if (existing.name === name) {
      return existing;
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.building.update({
          where: { id: existing.id },
          data: { name },
          select: buildingSelect,
        });
        await tx.classroom.updateMany({
          where: { location: existing.name },
          data: { location: name },
        });
        return updated;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('That building already exists');
      }
      throw error;
    }
  }

  async deleteBuilding(id: string, actorRole: Role) {
    this.assertClassroomManager(actorRole);
    const building = await this.prisma.building.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const assignedRooms = await this.prisma.classroom.count({
      where: { location: building.name },
    });
    if (assignedRooms > 0) {
      throw new ConflictException(
        `Cannot delete "${building.name}" while ${assignedRooms} classroom${assignedRooms === 1 ? '' : 's'} still use it`,
      );
    }

    await this.prisma.building.delete({ where: { id: building.id } });
    return { ok: true as const };
  }

  async saveClassroom(id: string | null, dto: SaveClassroomDto) {
    this.assertClassroomManager(dto.actorRole);
    if (dto.maxSeats < dto.seats) {
      throw new BadRequestException(
        'Maximum seats must be at least the fixed seats',
      );
    }

    const facilityIds = dto.builtInFacilityIds
      ? [
          ...new Set(
            dto.builtInFacilityIds.map((value) => value.trim()).filter(Boolean),
          ),
        ]
      : null;
    if (facilityIds) {
      const found = await this.prisma.facilityType.count({
        where: { id: { in: facilityIds } },
      });
      if (found !== facilityIds.length) {
        throw new BadRequestException('One or more facilities were not found');
      }
    }

    const location = dto.location.trim();
    await this.ensureBuilding(location);

    const data = {
      name: dto.name.trim(),
      location,
      seats: dto.seats,
      maxSeats: dto.maxSeats,
      ...(dto.isActive === undefined ? {} : { isActive: dto.isActive }),
      ...(facilityIds
        ? {
            builtInFacilities: {
              set: facilityIds.map((facilityId) => ({ id: facilityId })),
            },
          }
        : {}),
    };

    try {
      if (!id) {
        return await this.prisma.classroom.create({
          data: {
            name: data.name,
            location: data.location,
            seats: data.seats,
            maxSeats: data.maxSeats,
            isActive: dto.isActive ?? true,
            ...(facilityIds
              ? {
                  builtInFacilities: {
                    connect: facilityIds.map((facilityId) => ({
                      id: facilityId,
                    })),
                  },
                }
              : {}),
          },
          select: classroomSelect,
        });
      }
      const existing = await this.prisma.classroom.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException('Classroom not found');
      }
      return await this.prisma.classroom.update({
        where: { id },
        data,
        select: classroomSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A classroom with this name already exists in that location',
        );
      }
      throw error;
    }
  }

  /**
   * Hard-deletes a classroom. Soft delete is not used on Classroom (no `deletedAt`).
   * Any booking row (confirmed or cancelled) blocks deletion.
   */
  async deleteClassroom(id: string, actorRole: Role) {
    this.assertClassroomManager(actorRole);
    const classroom = await this.prisma.classroom.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!classroom) {
      throw new NotFoundException('Classroom not found');
    }

    const bookingCount = await this.prisma.booking.count({
      where: { classroomId: classroom.id },
    });
    if (bookingCount > 0) {
      throw new ConflictException(
        `Cannot delete "${classroom.name}" because it has existing bookings`,
      );
    }

    await this.prisma.classroom.delete({ where: { id: classroom.id } });
    return { ok: true as const };
  }

  private assertClassroomManager(actorRole?: Role) {
    if (!actorRole || !CLASSROOM_MANAGERS.has(actorRole)) {
      throw new ForbiddenException(
        'Only DI or Admin & Logistics can change classrooms',
      );
    }
  }

  private async ensureBuilding(name: string) {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BadRequestException('Building name is required');
    }
    await this.prisma.building.upsert({
      where: { name: trimmed },
      create: { name: trimmed },
      update: {},
    });
  }

  async create(dto: CreateBookingDto) {
    const booker = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: {
        id: true,
        status: true,
        staffType: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!booker) {
      throw new NotFoundException('User not found');
    }
    if (BLOCKED_BOOKER_STATUSES.includes(booker.status)) {
      throw new BadRequestException('This account cannot make bookings');
    }

    if (dto.type === BookingType.CLASSROOM && dto.facilityTypeId) {
      throw new BadRequestException(
        'A classroom booking cannot include a facility',
      );
    }
    if (dto.type === BookingType.FACILITY && dto.classroomId) {
      throw new BadRequestException(
        'A facility booking cannot include a classroom',
      );
    }
    if (dto.type === BookingType.CLASSROOM && dto.linkedClassroomBookingId) {
      throw new BadRequestException(
        'Only a facility can be linked to a classroom booking',
      );
    }

    const linkedId = dto.linkedClassroomBookingId?.trim();
    if (linkedId) {
      if (
        dto.isRecurring === true ||
        dto.recurrenceRule ||
        dto.occurrenceCount
      ) {
        throw new BadRequestException(
          'A facility linked to a classroom booking cannot repeat on its own',
        );
      }
      const linkedReason = dto.reason?.trim() ?? '';
      if (linkedReason.length < 3) {
        throw new BadRequestException(
          'A reason of at least 3 characters is required when linking a facility',
        );
      }
      return this.addLinkedFacilities(linkedId, {
        userId: dto.userId,
        reason: linkedReason,
        facilities: [
          {
            facilityTypeId: dto.facilityTypeId as string,
            quantity: dto.quantity ?? 1,
          },
        ],
      });
    }

    if (!dto.startDateTime || !dto.endDateTime) {
      throw new BadRequestException('Start and end times are required');
    }
    const first = parseBookingRange(dto.startDateTime, dto.endDateTime);
    const recurring = dto.isRecurring === true;
    if (recurring && (!dto.recurrenceRule || !dto.occurrenceCount)) {
      throw new BadRequestException(
        'A repeating booking needs a weekly or biweekly rule and how many times it repeats',
      );
    }
    if (!recurring && (dto.recurrenceRule || dto.occurrenceCount)) {
      throw new BadRequestException(
        'Set isRecurring to true to repeat a booking',
      );
    }

    const slots = expandSlots(
      first,
      recurring ? (dto.recurrenceRule as RecurrenceRule) : null,
      recurring ? (dto.occurrenceCount as number) : 1,
    );
    await this.holidays.assertRangesBookable(slots, booker.staffType);
    const affectedUserIds = [
      ...new Set([
        dto.userId,
        ...(dto.type === BookingType.CLASSROOM
          ? (dto.bookedForUserIds ?? [])
          : []),
      ]),
    ];
    await this.assertNoResignationPastLastDay(affectedUserIds, slots);
    await this.assertNoApprovedLeaveConflict(affectedUserIds, slots);
    const reason = dto.reason?.trim() || null;
    if (reason && reason.length < 3) {
      throw new BadRequestException('Reason must be at least 3 characters');
    }

    const bookings = await this.prisma.$transaction(async (tx) => {
      if (dto.type === BookingType.CLASSROOM) {
        return this.createClassroomBookings(tx, dto, slots, reason, recurring);
      }
      return this.createFacilityBookings(tx, dto, slots, reason, recurring);
    });

    // Notify booked-for recipients and Admin & Logistics operations on new bookings
    if (this.notifications && bookings.length > 0) {
      const firstBooking = bookings[0];
      const bookerName = formatPersonName(booker);
      const slotSummary = `${formatColombo(firstBooking.startDateTime)} – ${formatColombo(firstBooking.endDateTime)}`;
      const extraCount =
        bookings.length > 1 ? ` (+${bookings.length - 1} repeats)` : '';
      const notices: Array<{
        userId: string;
        type: NotificationType;
        title: string;
        message: string;
      }> = [];
      const seenUserIds = new Set<string>([dto.userId]);

      if (dto.type === BookingType.CLASSROOM) {
        const roomLabel = firstBooking.classroom?.name ?? 'a classroom';
        for (const uid of dto.bookedForUserIds ?? []) {
          if (!uid || seenUserIds.has(uid)) continue;
          seenUserIds.add(uid);
          notices.push({
            userId: uid,
            type: NotificationType.BOOKING_CREATED,
            title: `Booked for you: ${roomLabel}`,
            message: `${bookerName} booked ${roomLabel} for you on ${slotSummary}${extraCount}.`,
          });
        }
      }

      const adminUsers = await this.prisma.user.findMany({
        where: {
          role: Role.ADMIN_LOGISTICS,
          status: { notIn: BLOCKED_BOOKER_STATUSES },
        },
        select: { id: true },
      });
      const resourceLabel =
        dto.type === BookingType.CLASSROOM
          ? (firstBooking.classroom?.name ?? 'a classroom')
          : (firstBooking.facilityType?.name ?? 'a facility');
      const kindLabel =
        dto.type === BookingType.CLASSROOM
          ? 'classroom booking'
          : 'facility booking';
      for (const admin of adminUsers) {
        if (seenUserIds.has(admin.id)) continue;
        seenUserIds.add(admin.id);
        notices.push({
          userId: admin.id,
          type: NotificationType.BOOKING_CREATED,
          title: `New ${kindLabel}: ${resourceLabel}`,
          message: `${bookerName} booked ${resourceLabel} on ${slotSummary}${extraCount}.`,
        });
      }

      if (notices.length > 0) {
        await this.notifications.createMany(notices);
      }
    }

    return { bookings };
  }

  async findMine(query: FindMyBookingsQueryDto) {
    const rows = await this.prisma.booking.findMany({
      where: {
        OR: [
          { userId: query.userId },
          { bookedFor: { some: { userId: query.userId } } },
        ],
      },
      include: bookingInclude,
      orderBy: { startDateTime: 'desc' },
      take: 300,
    });
    return rows.map(withBookingDepartment);
  }

  /**
   * Every booking on the campus, newest first by default, one page at a time. Admin & Logistics only.
   * Facilities linked to a classroom booking are not rows of their own: they come back inside that booking.
   */
  async listAll(query: FindBookingsQueryDto) {
    if (query.actorRole !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only Admin & Logistics can view all bookings',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const now = new Date();
    const and: Prisma.BookingWhereInput[] = [
      { linkedClassroomBookingId: null },
    ];

    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException(
        'The start date must not be after the end date',
      );
    }
    if (query.from) {
      and.push({ startDateTime: { gte: colomboDayBounds(query.from).start } });
    }
    if (query.to) {
      and.push({ startDateTime: { lt: colomboDayBounds(query.to).end } });
    }
    if (query.roomId) and.push({ classroomId: query.roomId });
    if (query.building) and.push({ classroom: { location: query.building } });
    if (query.departmentId) {
      and.push({
        OR: [
          { departmentId: query.departmentId },
          {
            departmentId: null,
            user: { departmentId: query.departmentId },
          },
        ],
      });
    }
    if (query.status === 'CANCELLED') {
      and.push({ status: BookingStatus.CANCELLED });
    } else if (query.status === 'CONFIRMED') {
      and.push({ status: BookingStatus.CONFIRMED, endDateTime: { gte: now } });
    } else if (query.status === 'COMPLETED') {
      and.push({ status: BookingStatus.CONFIRMED, endDateTime: { lt: now } });
    }
    const search = query.search?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      and.push({
        OR: [
          { user: { fullName: contains } },
          { bookedFor: { some: { user: { fullName: contains } } } },
          { classroom: { name: contains } },
          { facilityType: { name: contains } },
        ],
      });
    }

    const where: Prisma.BookingWhereInput = { AND: and };
    const direction = query.sort === 'oldest' ? 'asc' : 'desc';
    const [total, items] = await this.prisma.$transaction([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        include: bookingInclude,
        orderBy: [{ startDateTime: direction }, { id: direction }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const pageCount = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map(withBookingDepartment),
      total,
      page,
      limit,
      pageCount,
      totalPages: pageCount,
    };
  }

  /**
   * Read-only public schedule of classroom bookings for one Asia/Colombo day. No authentication.
   * Only these fields leave this method: time, room, building, department name, the names of the
   * people the booking is for, the reason, seats, extra facilities and status.
   * Never selected: booker, emails, phone numbers, employee ids, special note, booking or user ids.
   */
  async listPublic(query: FindPublicBookingsQueryDto) {
    const date = query.date ?? colomboToday();
    const status = query.status ?? 'CONFIRMED';
    const day = colomboDayBounds(date);
    const now = new Date();

    const hrMeetingRows = this.prisma.hrMeetingRequest?.findMany
      ? await this.prisma.hrMeetingRequest.findMany({
          where: {
            bookingId: { not: null },
            meetingAt: { lt: day.end },
            meetingEndAt: { gt: day.start },
          },
          select: { bookingId: true },
          take: 200,
        })
      : [];
    const hrMeetingBookingIds = hrMeetingRows
      .map((row) => row.bookingId)
      .filter((id): id is string => Boolean(id));

    const where: Prisma.BookingWhereInput = {
      type: BookingType.CLASSROOM,
      linkedClassroomBookingId: null,
      ...(hrMeetingBookingIds.length > 0
        ? { id: { notIn: hrMeetingBookingIds } }
        : {}),
      startDateTime: { lt: day.end },
      endDateTime: { gt: day.start },
      classroom: query.building
        ? { is: { location: query.building } }
        : { isNot: null },
    };
    if (status === 'CANCELLED') {
      where.status = BookingStatus.CANCELLED;
    } else if (status === 'CONFIRMED') {
      where.status = BookingStatus.CONFIRMED;
      where.endDateTime = { gt: day.start, gte: now };
    } else if (status === 'COMPLETED') {
      where.status = BookingStatus.CONFIRMED;
      where.endDateTime = { gt: day.start, lt: now };
    }

    const [rows, buildingRows] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        select: {
          startDateTime: true,
          endDateTime: true,
          status: true,
          reasonType: true,
          seatCount: true,
          classroom: { select: { name: true, location: true } },
          department: { select: { name: true } },
          user: { select: { department: { select: { name: true } } } },
          bookedFor: {
            select: {
              user: {
                select: {
                  fullName: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
            orderBy: { user: { fullName: 'asc' } },
          },
          linkedFacilities: {
            select: {
              status: true,
              quantity: true,
              facilityType: { select: { name: true } },
            },
          },
        },
        orderBy: [{ startDateTime: 'asc' }, { id: 'asc' }],
        take: 500,
      }),
      this.prisma.classroom.findMany({
        where: { isActive: true },
        select: { location: true },
        distinct: ['location'],
        orderBy: { location: 'asc' },
      }),
    ]);

    const dateOnly = new Date(`${date}T00:00:00.000Z`);
    const managedHolidayRows = this.prisma.managedHoliday?.findMany
      ? await this.prisma.managedHoliday.findMany({
          where: {
            date: dateOnly,
            audience: HolidayAudience.ALL_STAFF,
          },
          select: { name: true, type: true, disableBooking: true },
          orderBy: { name: 'asc' },
        })
      : [];
    const statutory = findStatutoryHoliday(dateOnly);
    const holidays = [
      ...managedHolidayRows.map((h) => ({
        name: h.name,
        type: h.type,
        disableBooking: h.disableBooking,
      })),
      ...(statutory &&
      !managedHolidayRows.some(
        (h) => h.name.toLowerCase() === statutory.name.toLowerCase(),
      )
        ? [
            {
              name: statutory.name,
              type: 'STATUTORY',
              disableBooking: false,
            },
          ]
        : []),
    ];

    return {
      date,
      buildings: buildingRows.map((row) => row.location),
      holidays,
      items: rows.map((row) => {
        const cancelled = row.status === BookingStatus.CANCELLED;
        return {
          startDateTime: row.startDateTime,
          endDateTime: row.endDateTime,
          room: row.classroom?.name ?? '',
          building: row.classroom?.location ?? '',
          department: row.department?.name ?? row.user.department?.name ?? null,
          bookFor: row.bookedFor.map((entry) => formatPersonName(entry.user)),
          reason: publicReasonText(row.reasonType),
          seats: row.seatCount,
          facilities: row.linkedFacilities
            .filter(
              (link) => cancelled || link.status === BookingStatus.CONFIRMED,
            )
            .filter((link) => link.facilityType)
            .map((link) => ({
              name: link.facilityType?.name ?? '',
              quantity: link.quantity,
            })),
          status: cancelled
            ? 'CANCELLED'
            : row.endDateTime.getTime() < now.getTime()
              ? 'COMPLETED'
              : 'CONFIRMED',
        };
      }),
    };
  }

  async findOnDate(query: { date: string; type?: BookingType }) {
    const day = colomboDayBounds(query.date);
    const rows = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        ...(query.type ? { type: query.type } : {}),
        startDateTime: { lt: day.end },
        endDateTime: { gt: day.start },
      },
      include: bookingInclude,
      orderBy: [{ startDateTime: 'asc' }, { id: 'asc' }],
    });
    return rows.map(withBookingDepartment);
  }

  /** Confirmed bookings overlapping an inclusive Asia/Colombo day range (for month calendar). */
  async findInRange(query: { from: string; to: string; type?: BookingType }) {
    const from = colomboDayBounds(query.from);
    const to = colomboDayBounds(query.to);
    if (from.start.getTime() > to.start.getTime()) {
      throw new BadRequestException('from must be on or before to');
    }
    const maxSpanMs = 95 * 24 * 60 * 60 * 1000;
    if (to.end.getTime() - from.start.getTime() > maxSpanMs) {
      throw new BadRequestException('Date range cannot exceed 95 days');
    }
    const rows = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        ...(query.type ? { type: query.type } : {}),
        startDateTime: { lt: to.end },
        endDateTime: { gt: from.start },
      },
      include: bookingInclude,
      orderBy: [{ startDateTime: 'asc' }, { id: 'asc' }],
    });
    return rows.map(withBookingDepartment);
  }

  async cancel(id: string, dto: CancelBookingDto) {
    const actor = await this.prisma.user.findUnique({
      where: { id: dto.actorUserId },
      select: { id: true, fullName: true, firstName: true, lastName: true },
    });
    if (!actor) {
      throw new NotFoundException('User not found');
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('This booking is already cancelled');
    }

    const isOwner = booking.userId === dto.actorUserId;
    if (!isOwner && !isSystemAdminRole(dto.actorRole)) {
      throw new ForbiddenException(
        'Only the person who booked this, or HR, DI, or Admin & Logistics, can cancel it',
      );
    }

    const cancelledReason = dto.cancelledReason.trim();
    if (cancelledReason.length < 3) {
      throw new BadRequestException(
        'Cancellation reason must be at least 3 characters',
      );
    }

    try {
      let linkedMeeting: {
        id: string;
        userId: string;
        hrUserId: string;
        meetingAt: Date;
      } | null = null;
      const cancelled = await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const updated = await tx.booking.update({
          where: { id, status: BookingStatus.CONFIRMED },
          data: {
            status: BookingStatus.CANCELLED,
            cancelledReason,
          },
          include: bookingInclude,
        });
        if (updated.type === BookingType.CLASSROOM) {
          await tx.booking.updateMany({
            where: {
              linkedClassroomBookingId: id,
              status: BookingStatus.CONFIRMED,
            },
            data: {
              status: BookingStatus.CANCELLED,
              cancelledReason,
            },
          });
        }
        // Sync linked HR meeting + campus calendar events if this Boardroom booking belongs to an HR meeting
        const hrMeeting = await tx.hrMeetingRequest.findFirst({
          where: { bookingId: id, cancelledAt: null },
          select: { id: true, userId: true, hrUserId: true, meetingAt: true },
        });
        if (hrMeeting) {
          linkedMeeting = hrMeeting;
          await tx.hrMeetingRequest.update({
            where: { id: hrMeeting.id },
            data: { cancelledAt: now },
          });
          await tx.campusCalendarEvent.updateMany({
            where: {
              OR: [{ meetingId: hrMeeting.id }, { bookingId: id }],
              cancelledAt: null,
            },
            data: { cancelledAt: now, cancelReason: cancelledReason },
          });
        }
        return tx.booking.findUniqueOrThrow({
          where: { id },
          include: bookingInclude,
        });
      });

      if (this.notifications) {
        const actorName = formatPersonName(actor);
        const itemLabel =
          cancelled.classroom?.name ??
          cancelled.facilityType?.name ??
          'booking';
        const slotSummary = `${formatColombo(cancelled.startDateTime)} – ${formatColombo(cancelled.endDateTime)}`;
        if (linkedMeeting) {
          const meetingRef = linkedMeeting as {
            id: string;
            userId: string;
            hrUserId: string;
          };
          const hrAdmins = await this.prisma.user.findMany({
            where: {
              role: Role.HR,
              status: { notIn: BLOCKED_BOOKER_STATUSES },
            },
            select: { id: true },
          });
          const targets = [
            ...new Set([
              meetingRef.userId,
              meetingRef.hrUserId,
              ...hrAdmins.map((u) => u.id),
            ]),
          ].filter((uid) => uid !== dto.actorUserId);
          if (targets.length > 0) {
            await this.notifications.safeCreateMany(
              targets.map((userId) => ({
                userId,
                type: NotificationType.HR_MEETING_CANCELLED,
                title: 'HR meeting cancelled',
                message: `${actorName} cancelled the Boardroom HR meeting on ${slotSummary}. Reason: ${cancelledReason}`,
              })),
              { skipEntityCheck: true, context: 'bookings.cancelHrMeeting' },
            );
          }
        } else {
          const adminUsers = await this.prisma.user.findMany({
            where: {
              role: Role.ADMIN_LOGISTICS,
              status: { notIn: BLOCKED_BOOKER_STATUSES },
              id: { not: dto.actorUserId },
            },
            select: { id: true },
          });
          const notifyIds = new Set<string>(adminUsers.map((a) => a.id));
          if (!isOwner) notifyIds.add(cancelled.userId);
          for (const entry of cancelled.bookedFor ?? []) {
            if (entry.user.id !== dto.actorUserId) {
              notifyIds.add(entry.user.id);
            }
          }
          notifyIds.delete(dto.actorUserId);
          if (notifyIds.size > 0) {
            await this.notifications.safeCreateMany(
              [...notifyIds].map((userId) => ({
                userId,
                type: NotificationType.BOOKING_CANCELLED,
                title: `Booking cancelled: ${itemLabel}`,
                message: `${actorName} cancelled ${itemLabel} (${slotSummary}). Reason: ${cancelledReason}`,
              })),
              { skipEntityCheck: true, context: 'bookings.cancel' },
            );
          }
        }
      }

      return withBookingDepartment(cancelled);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new BadRequestException('This booking is already cancelled');
      }
      throw error;
    }
  }

  private async createClassroomBookings(
    tx: Prisma.TransactionClient,
    dto: CreateBookingDto,
    slots: BookingSlot[],
    reason: string | null,
    recurring: boolean,
  ) {
    const classroomId = dto.classroomId as string;
    await tx.$queryRaw`SELECT id FROM classrooms WHERE id = ${classroomId} FOR UPDATE`;

    const classroom = await tx.classroom.findUnique({
      where: { id: classroomId },
      select: {
        id: true,
        name: true,
        location: true,
        seats: true,
        maxSeats: true,
        isActive: true,
        builtInFacilities: { select: { name: true } },
      },
    });
    if (!classroom) {
      throw new NotFoundException('Classroom not found');
    }
    if (!classroom.isActive) {
      throw new BadRequestException(
        'This classroom is not available for booking',
      );
    }

    const reasonType = dto.reasonType;
    if (!reasonType) {
      throw new BadRequestException('Choose a reason for this booking');
    }
    if (reasonType === BookingReasonType.OTHER && !reason) {
      throw new BadRequestException(
        'Describe the reason when you choose Other',
      );
    }

    const needsProjector = classroomHasProjector(classroom.builtInFacilities);
    const projectorReasonType = dto.projectorReasonType ?? null;
    const projectorReasonText = dto.projectorReason?.trim() || null;
    if (needsProjector) {
      if (!projectorReasonType) {
        throw new BadRequestException(
          'Choose why you need the Projector in this classroom',
        );
      }
      if (
        projectorReasonType === ProjectorReasonType.OTHER &&
        (!projectorReasonText || projectorReasonText.length < 3)
      ) {
        throw new BadRequestException(
          'Describe why you need the Projector when you choose Other',
        );
      }
    }

    const departmentId = dto.departmentId?.trim();
    if (!departmentId) {
      throw new BadRequestException('Choose a department');
    }
    const department = await tx.department.findUnique({
      where: { id: departmentId },
      select: { id: true, isActive: true },
    });
    if (!department) {
      throw new NotFoundException('Department not found');
    }
    if (!department.isActive) {
      throw new BadRequestException('This department is not active');
    }
    const bookedForUserIds = [...new Set(dto.bookedForUserIds ?? [])];
    if (bookedForUserIds.length === 0) {
      throw new BadRequestException('Choose who this booking is for');
    }
    // Serialize concurrent classroom bookings for the same attendees in deterministic lock order.
    const sortedBookedForIds = [...bookedForUserIds].sort();
    if (typeof tx.$queryRaw === 'function') {
      await tx.$queryRaw`SELECT id FROM "users" WHERE id = ANY(${sortedBookedForIds}::text[]) ORDER BY id FOR UPDATE`;
    }
    const bookerProfile = await tx.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, departmentId: true },
    });
    if (!bookerProfile) {
      throw new NotFoundException('User not found');
    }
    const bookedForUsers = await tx.user.findMany({
      where: { id: { in: bookedForUserIds } },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        status: true,
        departmentId: true,
      },
    });
    if (bookedForUsers.length !== bookedForUserIds.length) {
      throw new NotFoundException('One or more people were not found');
    }
    const blockedPerson = bookedForUsers.find((person) =>
      BLOCKED_BOOKER_STATUSES.includes(person.status),
    );
    if (blockedPerson) {
      throw new BadRequestException(
        `${formatPersonName(blockedPerson)} can no longer be booked for`,
      );
    }
    const canBookAnyDepartment =
      dto.actorRole != null && isSystemAdminRole(dto.actorRole);
    if (!canBookAnyDepartment) {
      if (!bookerProfile.departmentId) {
        const onlySelf =
          bookedForUserIds.length === 1 && bookedForUserIds[0] === dto.userId;
        if (!onlySelf) {
          throw new BadRequestException(
            'You need a department before booking for other people',
          );
        }
      } else {
        const outsideDept = bookedForUsers.find(
          (person) => person.departmentId !== bookerProfile.departmentId,
        );
        if (outsideDept) {
          throw new BadRequestException(
            `${formatPersonName(outsideDept)} is not in your department`,
          );
        }
      }
    }

    const settings = await tx.systemSettings.findUnique({
      where: { id: 'default' },
      select: { classroomLeadTimeHours: true },
    });
    const leadHours =
      settings?.classroomLeadTimeHours ?? DEFAULT_CLASSROOM_LEAD_TIME_HOURS;
    this.assertLeadTime(slots[0], leadHours, classroom.name);
    if (dto.seatCount == null || dto.seatCount < 1) {
      throw new BadRequestException(
        'Enter how many seats this classroom booking needs',
      );
    }
    if (dto.seatCount > classroom.maxSeats) {
      throw new BadRequestException(
        `${classroom.name} seats at most ${classroom.maxSeats}`,
      );
    }

    let validSiblingIds: string[] = [];
    if (dto.siblingBookingIds && dto.siblingBookingIds.length > 0) {
      const siblings = await tx.booking.findMany({
        where: {
          id: { in: dto.siblingBookingIds },
          userId: dto.userId,
          type: BookingType.CLASSROOM,
          status: BookingStatus.CONFIRMED,
          classroomId: { not: classroomId },
        },
        select: { id: true },
      });
      validSiblingIds = siblings.map((row) => row.id);
    }

    // Single range query for all slots (avoids 2*N queries on 52-week recurring bookings)
    const minStart = slots.reduce(
      (min, s) => (s.start < min ? s.start : min),
      slots[0].start,
    );
    const maxEnd = slots.reduce(
      (max, s) => (s.end > max ? s.end : max),
      slots[0].end,
    );
    const existingOverlaps = await tx.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        ...(validSiblingIds.length > 0
          ? { id: { notIn: validSiblingIds } }
          : {}),
        startDateTime: { lt: maxEnd },
        endDateTime: { gt: minStart },
        OR: [
          { classroomId },
          { userId: { in: bookedForUserIds } },
          { bookedFor: { some: { userId: { in: bookedForUserIds } } } },
        ],
      },
      select: {
        classroomId: true,
        startDateTime: true,
        endDateTime: true,
        userId: true,
        user: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
          },
        },
        bookedFor: {
          where: { userId: { in: bookedForUserIds } },
          select: {
            user: {
              select: {
                id: true,
                fullName: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      if (siblingOverlapCount(slots, index) > 0) {
        throw new BadRequestException(
          'These repeats overlap each other. Shorten each booking or leave more time between them.',
        );
      }
      const roomTaken = existingOverlaps.some(
        (row) =>
          row.classroomId === classroomId &&
          row.startDateTime < slot.end &&
          row.endDateTime > slot.start,
      );
      if (roomTaken) {
        throw new ConflictException(
          `${classroom.name} (${classroom.location}) is already booked ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
        );
      }

      const personBusy = existingOverlaps.find(
        (row) =>
          row.startDateTime < slot.end &&
          row.endDateTime > slot.start &&
          (bookedForUserIds.includes(row.userId) || row.bookedFor.length > 0),
      );
      if (personBusy) {
        const conflictPerson =
          personBusy.bookedFor[0]?.user ??
          (bookedForUserIds.includes(personBusy.userId)
            ? personBusy.user
            : null);
        const conflictName = conflictPerson
          ? formatPersonName(conflictPerson)
          : 'Someone on this booking';
        throw new ConflictException(
          `${conflictName} is already booked ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
        );
      }
    }

    return this.insertSlots(tx, {
      type: BookingType.CLASSROOM,
      classroomId,
      facilityTypeId: null,
      userId: dto.userId,
      seatCount: dto.seatCount,
      reasonType,
      reason: reasonType === BookingReasonType.OTHER ? reason : null,
      projectorReasonType: needsProjector ? projectorReasonType : null,
      projectorReason:
        needsProjector && projectorReasonType === ProjectorReasonType.OTHER
          ? projectorReasonText
          : null,
      departmentId: department.id,
      specialNote: dto.specialNote?.trim() || null,
      bookedForUserIds,
      recurring,
      recurrenceRule: recurring ? (dto.recurrenceRule ?? null) : null,
      slots,
    });
  }

  /**
   * Adds one or more facilities to the booker's own classroom booking. Each facility row copies the
   * classroom booking's exact start and end. All rows are created together, or none are.
   */
  async addLinkedFacilities(
    classroomBookingId: string,
    dto: AddLinkedFacilitiesDto,
  ) {
    const booker = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: {
        id: true,
        status: true,
        staffType: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!booker) {
      throw new NotFoundException('User not found');
    }
    if (BLOCKED_BOOKER_STATUSES.includes(booker.status)) {
      throw new BadRequestException('This account cannot make bookings');
    }

    const ids = dto.facilities.map((item) => item.facilityTypeId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each facility can only be listed once');
    }
    const reason = dto.reason?.trim() || null;
    if (!reason || reason.length < 3) {
      throw new BadRequestException('Enter a reason (at least 3 characters)');
    }

    const bookings = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "bookings" WHERE id = ${classroomBookingId} FOR UPDATE`;
      }
      const parent = await tx.booking.findUnique({
        where: { id: classroomBookingId },
        select: {
          id: true,
          type: true,
          status: true,
          userId: true,
          startDateTime: true,
          endDateTime: true,
        },
      });
      if (!parent || parent.type !== BookingType.CLASSROOM) {
        throw new NotFoundException('Classroom booking not found');
      }
      if (parent.userId !== dto.userId) {
        throw new ForbiddenException(
          'You can only add a facility to your own classroom booking',
        );
      }
      if (parent.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestException('This classroom booking is cancelled');
      }
      if (parent.endDateTime.getTime() <= Date.now()) {
        throw new BadRequestException(
          'This classroom booking has already ended',
        );
      }
      const slot: BookingSlot = {
        start: parent.startDateTime,
        end: parent.endDateTime,
      };
      await this.holidays.assertRangesBookable([slot], booker.staffType);

      // Lock in a stable order so two requests for the same facilities cannot deadlock.
      const ordered = [...dto.facilities].sort((x, y) =>
        x.facilityTypeId.localeCompare(y.facilityTypeId),
      );
      for (const item of ordered) {
        const facility = await this.loadBookableFacility(
          tx,
          item.facilityTypeId,
        );

        const earliest = Date.now() + facility.leadTimeHours * 60 * 60 * 1000;
        if (slot.start.getTime() < earliest) {
          throw new BadRequestException(
            `${facility.name} must be booked at least ${facility.leadTimeHours} hours ahead, and this classroom booking starts sooner`,
          );
        }
        const alreadyLinked = await tx.booking.count({
          where: {
            linkedClassroomBookingId: parent.id,
            facilityTypeId: facility.id,
            status: BookingStatus.CONFIRMED,
          },
        });
        if (alreadyLinked > 0) {
          throw new ConflictException(
            `${facility.name} is already added to this classroom booking`,
          );
        }
        const taken = await this.unitsTaken(tx, facility.id, slot);
        if (taken + item.quantity > facility.units) {
          const free = Math.max(0, facility.units - taken);
          throw new ConflictException(
            `Only ${free} of ${facility.units} ${facility.name} units are free ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
          );
        }
      }

      const created = [];
      for (const item of dto.facilities) {
        const rows = await this.insertSlots(tx, {
          type: BookingType.FACILITY,
          classroomId: null,
          facilityTypeId: item.facilityTypeId,
          linkedClassroomBookingId: parent.id,
          userId: dto.userId,
          seatCount: null,
          quantity: item.quantity,
          reason,
          recurring: false,
          recurrenceRule: null,
          slots: [slot],
        });
        created.push(...rows);
      }
      return created;
    });

    if (this.notifications && bookings.length > 0) {
      const [adminUsers, parentAttendees] = await Promise.all([
        this.prisma.user.findMany({
          where: {
            role: Role.ADMIN_LOGISTICS,
            status: { notIn: BLOCKED_BOOKER_STATUSES },
            id: { not: dto.userId },
          },
          select: { id: true },
        }),
        this.prisma.bookingBookedFor.findMany({
          where: { bookingId: classroomBookingId },
          select: { userId: true },
        }),
      ]);
      const recipientIds = new Set<string>([
        ...adminUsers.map((a) => a.id),
        ...parentAttendees.map((p) => p.userId),
      ]);
      recipientIds.delete(dto.userId);
      if (recipientIds.size > 0) {
        const firstBooking = bookings[0];
        const facilityNames = bookings
          .map((row) => row.facilityType?.name)
          .filter((name): name is string => Boolean(name));
        const label =
          facilityNames.length > 0
            ? facilityNames.join(', ')
            : 'facility items';
        const slotSummary = `${formatColombo(firstBooking.startDateTime)} – ${formatColombo(firstBooking.endDateTime)}`;
        await this.notifications.safeCreateMany(
          [...recipientIds].map((userId) => ({
            userId,
            type: NotificationType.BOOKING_CREATED,
            title: 'Facility added to booking',
            message: `${formatPersonName(booker)} added ${label} for ${slotSummary}.`,
          })),
          { skipEntityCheck: true, context: 'bookings.addLinkedFacilities' },
        );
      }
    }
    return { bookings };
  }

  /**
   * Locks the facility type row and rejects missing, inactive, or fully used types.
   * `units` is the live count of bookable units (AVAILABLE assets of the linked type, or the stored quantity).
   */
  private async loadBookableFacility(
    tx: Prisma.TransactionClient,
    facilityTypeId: string,
  ) {
    await tx.$queryRaw`SELECT id FROM facility_types WHERE id = ${facilityTypeId} FOR UPDATE`;
    const facility = await tx.facilityType.findUnique({
      where: { id: facilityTypeId },
      select: {
        id: true,
        name: true,
        category: true,
        assetType: true,
        availableQuantity: true,
        leadTimeHours: true,
        isActive: true,
      },
    });
    if (!facility) {
      throw new NotFoundException('Facility not found');
    }
    if (!facility.isActive) {
      throw new BadRequestException(
        'This facility is not available for booking',
      );
    }
    const units = await this.unitsAvailable(tx, facility);
    if (units < 1) {
      throw new ConflictException(`No ${facility.name} units are available`);
    }
    return { ...facility, units };
  }

  private async createFacilityBookings(
    tx: Prisma.TransactionClient,
    dto: CreateBookingDto,
    slots: BookingSlot[],
    reason: string | null,
    recurring: boolean,
  ) {
    const facilityTypeId = dto.facilityTypeId as string;
    const facility = await this.loadBookableFacility(tx, facilityTypeId);
    const quantity = dto.quantity ?? 1;

    this.assertLeadTime(slots[0], facility.leadTimeHours, facility.name);

    const windowStart = slots.reduce(
      (min, slot) => (slot.start < min ? slot.start : min),
      slots[0].start,
    );
    const windowEnd = slots.reduce(
      (max, slot) => (slot.end > max ? slot.end : max),
      slots[0].end,
    );
    const overlapping = await tx.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        facilityTypeId,
        startDateTime: { lt: windowEnd },
        endDateTime: { gt: windowStart },
      },
      select: { startDateTime: true, endDateTime: true, quantity: true },
    });

    const existingIntervals = overlapping.map((row) => ({
      start: row.startDateTime,
      end: row.endDateTime,
      quantity: row.quantity,
    }));
    const requestedIntervals = slots.map((slot) => ({
      start: slot.start,
      end: slot.end,
      quantity,
    }));
    const combinedIntervals = [...existingIntervals, ...requestedIntervals];

    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const peakTotal = peakConcurrentQuantity(slot, combinedIntervals);
      if (peakTotal > facility.units) {
        const siblings = siblingOverlapCount(slots, index);
        const taken = peakConcurrentQuantity(slot, existingIntervals);
        const overlapNote =
          siblings > 0
            ? `${taken} already booked and ${siblings} other repeats in this request overlap`
            : `${taken} already booked`;
        throw new ConflictException(
          `Only ${facility.units} ${facility.name} units are available (${overlapNote}) ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
        );
      }
    }

    return this.insertSlots(tx, {
      type: BookingType.FACILITY,
      classroomId: null,
      facilityTypeId,
      userId: dto.userId,
      seatCount: null,
      quantity,
      reason,
      recurring,
      recurrenceRule: recurring ? (dto.recurrenceRule ?? null) : null,
      slots,
    });
  }

  private assertLeadTime(slot: BookingSlot, leadHours: number, label: string) {
    const earliest = Date.now() + leadHours * 60 * 60 * 1000;
    if (slot.start.getTime() >= earliest) return;
    if (leadHours <= 0) {
      throw new BadRequestException('The booking must start in the future');
    }
    throw new BadRequestException(
      `${label} must be booked at least ${leadHours} hours ahead`,
    );
  }

  private async insertSlots(
    tx: Prisma.TransactionClient,
    input: {
      type: BookingType;
      classroomId: string | null;
      facilityTypeId: string | null;
      linkedClassroomBookingId?: string | null;
      userId: string;
      seatCount: number | null;
      quantity?: number;
      reasonType?: BookingReasonType | null;
      reason: string | null;
      projectorReasonType?: ProjectorReasonType | null;
      projectorReason?: string | null;
      departmentId?: string | null;
      specialNote?: string | null;
      bookedForUserIds?: string[];
      recurring: boolean;
      recurrenceRule: RecurrenceRule | null;
      slots: BookingSlot[];
    },
  ) {
    const inserted = await tx.booking.createManyAndReturn({
      data: input.slots.map((slot) => ({
        type: input.type,
        classroomId: input.classroomId,
        facilityTypeId: input.facilityTypeId,
        linkedClassroomBookingId: input.linkedClassroomBookingId ?? null,
        userId: input.userId,
        seatCount: input.seatCount,
        quantity: input.quantity ?? 1,
        reasonType: input.reasonType ?? null,
        projectorReasonType: input.projectorReasonType ?? null,
        projectorReason: input.projectorReason ?? null,
        departmentId: input.departmentId ?? null,
        specialNote: input.specialNote ?? null,
        startDateTime: slot.start,
        endDateTime: slot.end,
        reason: input.reason,
        status: BookingStatus.CONFIRMED,
        isRecurring: input.recurring,
        recurrenceRule: input.recurrenceRule,
      })),
      select: { id: true },
    });

    if (input.bookedForUserIds?.length) {
      await tx.bookingBookedFor.createMany({
        data: inserted.flatMap((row) =>
          input.bookedForUserIds!.map((userId) => ({
            bookingId: row.id,
            userId,
          })),
        ),
      });
    }

    const rows = await tx.booking.findMany({
      where: { id: { in: inserted.map((row) => row.id) } },
      include: bookingInclude,
      orderBy: { startDateTime: 'asc' },
    });
    return rows.map(withBookingDepartment);
  }

  /** Reject bookings scheduled after a staff member's active resignation last working day. */
  private async assertNoResignationPastLastDay(
    userIds: string[],
    slots: BookingSlot[],
  ) {
    if (userIds.length === 0 || slots.length === 0) return;
    const lastDays = await activeResignationLastDays(this.prisma, userIds);
    if (lastDays.size === 0) return;
    const slotKeys = [
      ...new Set(
        slots.flatMap((slot) => enumerateColomboDateKeys(slot.start, slot.end)),
      ),
    ];
    for (const [uid, lastDay] of lastDays.entries()) {
      const pastDay = slotKeys.find((key) => key > lastDay);
      if (pastDay) {
        const user = await this.prisma.user.findUnique({
          where: { id: uid },
          select: { fullName: true, firstName: true, lastName: true },
        });
        const label = user ? formatPersonName(user) : 'This staff member';
        throw new BadRequestException(
          `${label} cannot be booked on ${pastDay} (after last working day ${lastDay}).`,
        );
      }
    }
  }

  /** Reject bookings when the booker or a Book-for attendee is on approved full-day leave. */
  private async assertNoApprovedLeaveConflict(
    userIds: string[],
    slots: BookingSlot[],
  ) {
    if (userIds.length === 0 || slots.length === 0) {
      return;
    }
    const slotKeys = [
      ...new Set(
        slots.flatMap((slot) => enumerateColomboDateKeys(slot.start, slot.end)),
      ),
    ].sort();
    if (slotKeys.length === 0) return;

    if (typeof this.prisma.leaveRequest?.findMany === 'function') {
      const minDate = new Date(`${slotKeys[0]}T00:00:00.000Z`);
      const maxDate = new Date(
        `${slotKeys[slotKeys.length - 1]}T00:00:00.000Z`,
      );

      const leaves = await this.prisma.leaveRequest.findMany({
        where: {
          userId: { in: userIds },
          status: LeaveStatus.APPROVED,
          isHalfDay: false,
          shortLeaveDuration: null,
          startDate: { lte: maxDate },
          endDate: { gte: minDate },
        },
        select: {
          userId: true,
          startDate: true,
          endDate: true,
          user: { select: { fullName: true, firstName: true, lastName: true } },
        },
      });

      for (const leave of leaves) {
        const startKey = leave.startDate.toISOString().slice(0, 10);
        const endKey = leave.endDate.toISOString().slice(0, 10);
        const conflictKey = slotKeys.find(
          (key) => key >= startKey && key <= endKey,
        );
        if (conflictKey) {
          throw new BadRequestException(
            `${formatPersonName(leave.user)} is on approved leave on ${conflictKey} and cannot be booked.`,
          );
        }
      }
    }

    if (typeof this.prisma.annualLeaveSubmission?.findMany === 'function') {
      const years = [
        ...new Set(slotKeys.map((key) => Number.parseInt(key.slice(0, 4), 10))),
      ].filter((year) => Number.isFinite(year));
      if (years.length > 0) {
        const slotKeySet = new Set(slotKeys);
        const plans = await this.prisma.annualLeaveSubmission.findMany({
          where: {
            userId: { in: userIds },
            status: AnnualLeaveSubmissionStatus.APPROVED,
            targetYear: { in: years },
          },
          select: {
            userId: true,
            dates: true,
            user: {
              select: { fullName: true, firstName: true, lastName: true },
            },
          },
        });
        for (const plan of plans) {
          const conflictKey = plan.dates.find((d) => slotKeySet.has(d));
          if (conflictKey) {
            throw new BadRequestException(
              `${formatPersonName(plan.user)} has approved planned annual leave on ${conflictKey} and cannot be booked.`,
            );
          }
        }
      }
    }
  }
}
