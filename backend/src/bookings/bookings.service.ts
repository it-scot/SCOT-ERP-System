import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  BookingType,
  EmploymentStatus,
  Prisma,
  RecurrenceRule,
  Role,
} from '@prisma/client';
import { isSystemAdminRole } from '../common/system-admins';
import { PrismaService } from '../prisma/prisma.service';
import {
  BookingSlot,
  colomboDayBounds,
  expandSlots,
  formatColombo,
  parseBookingRange,
  siblingOverlapCount,
} from './booking-rules';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { SaveClassroomDto } from './dto/save-classroom.dto';
import { FindBookingsQueryDto } from './dto/find-bookings-query.dto';
import { FindMyBookingsQueryDto } from './dto/find-my-bookings-query.dto';
import {
  DEFAULT_CLASSROOM_LEAD_TIME_HOURS,
  PROJECTOR_FACILITY_NAME,
} from './facility-catalog';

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

const facilitySelect = {
  id: true,
  name: true,
  availableQuantity: true,
  leadTimeHours: true,
  isActive: true,
  category: true,
} as const;

const bookingInclude = {
  user: {
    select: { id: true, fullName: true, employeeId: true, role: true },
  },
  classroom: {
    select: { id: true, name: true, location: true, seats: true, maxSeats: true },
  },
  facilityType: {
    select: {
      id: true,
      name: true,
      category: true,
      availableQuantity: true,
      leadTimeHours: true,
    },
  },
  linkedFacilities: {
    select: {
      id: true,
      status: true,
      facilityType: { select: { id: true, name: true } },
    },
    orderBy: { facilityType: { name: 'asc' as const } },
  },
} satisfies Prisma.BookingInclude;

const BLOCKED_BOOKER_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
];

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  listFacilities() {
    return this.prisma.facilityType.findMany({
      select: facilitySelect,
      orderBy: { name: 'asc' },
    });
  }

  listClassrooms() {
    return this.prisma.classroom.findMany({
      select: classroomSelect,
      orderBy: [{ location: 'asc' }, { name: 'asc' }],
    });
  }

  async saveClassroom(id: string | null, dto: SaveClassroomDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can change classrooms');
    }
    if (dto.maxSeats < dto.seats) {
      throw new BadRequestException('Maximum seats must be at least the fixed seats');
    }

    const data = {
      name: dto.name.trim(),
      location: dto.location.trim(),
      seats: dto.seats,
      maxSeats: dto.maxSeats,
      ...(dto.isActive === undefined ? {} : { isActive: dto.isActive }),
    };

    try {
      if (!id) {
        return await this.prisma.classroom.create({
          data: { ...data, isActive: dto.isActive ?? true },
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

  async create(dto: CreateBookingDto) {
    const booker = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, status: true },
    });
    if (!booker) {
      throw new NotFoundException('User not found');
    }
    if (BLOCKED_BOOKER_STATUSES.includes(booker.status)) {
      throw new BadRequestException('This account cannot make bookings');
    }

    if (dto.type === BookingType.CLASSROOM && dto.facilityTypeId) {
      throw new BadRequestException('A classroom booking cannot include a facility');
    }
    if (dto.type === BookingType.FACILITY && dto.classroomId) {
      throw new BadRequestException('A facility booking cannot include a classroom');
    }
    if (dto.type === BookingType.FACILITY && (dto.facilityTypeIds?.length ?? 0) > 0) {
      throw new BadRequestException(
        'Book one facility at a time, or add facilities from a classroom booking',
      );
    }

    const first = parseBookingRange(dto.startDateTime, dto.endDateTime);
    const recurring = dto.isRecurring === true;
    if (recurring && (!dto.recurrenceRule || !dto.occurrenceCount)) {
      throw new BadRequestException(
        'A repeating booking needs a weekly or biweekly rule and how many times it repeats',
      );
    }
    if (!recurring && (dto.recurrenceRule || dto.occurrenceCount)) {
      throw new BadRequestException('Set isRecurring to true to repeat a booking');
    }

    const slots = expandSlots(
      first,
      recurring ? (dto.recurrenceRule as RecurrenceRule) : null,
      recurring ? (dto.occurrenceCount as number) : 1,
    );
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

    return { bookings };
  }

  findMine(query: FindMyBookingsQueryDto) {
    return this.prisma.booking.findMany({
      where: { userId: query.userId },
      include: bookingInclude,
      orderBy: { startDateTime: 'desc' },
    });
  }

  findOnDate(query: FindBookingsQueryDto) {
    const day = colomboDayBounds(query.date);
    return this.prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        ...(query.type ? { type: query.type } : {}),
        startDateTime: { lt: day.end },
        endDateTime: { gt: day.start },
      },
      include: bookingInclude,
      orderBy: [{ startDateTime: 'asc' }, { id: 'asc' }],
    });
  }

  async cancel(id: string, dto: CancelBookingDto) {
    const actor = await this.prisma.user.findUnique({
      where: { id: dto.actorUserId },
      select: { id: true },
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
      throw new BadRequestException('Cancellation reason must be at least 3 characters');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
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
        return tx.booking.findUniqueOrThrow({
          where: { id },
          include: bookingInclude,
        });
      });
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
      throw new BadRequestException('This classroom is not available for booking');
    }

    const needsReason = classroom.builtInFacilities.some(
      (facility) => facility.name === PROJECTOR_FACILITY_NAME,
    );
    if (needsReason && !reason) {
      throw new BadRequestException(
        'Classrooms with a built-in Projector need a reason (at least 3 characters)',
      );
    }

    const settings = await tx.systemSettings.findUnique({
      where: { id: 'default' },
      select: { classroomLeadTimeHours: true },
    });
    const leadHours =
      settings?.classroomLeadTimeHours ?? DEFAULT_CLASSROOM_LEAD_TIME_HOURS;
    this.assertLeadTime(slots[0], leadHours, classroom.name);
    if (dto.seatCount == null || dto.seatCount < 1) {
      throw new BadRequestException('Enter how many seats this classroom booking needs');
    }
    if (dto.seatCount > classroom.maxSeats) {
      throw new BadRequestException(
        `${classroom.name} seats at most ${classroom.maxSeats}`,
      );
    }

    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      if (siblingOverlapCount(slots, index) > 0) {
        throw new BadRequestException(
          'These repeats overlap each other. Shorten each booking or leave more time between them.',
        );
      }
      const taken = await tx.booking.count({
        where: {
          status: BookingStatus.CONFIRMED,
          classroomId,
          startDateTime: { lt: slot.end },
          endDateTime: { gt: slot.start },
        },
      });
      if (taken > 0) {
        throw new ConflictException(
          `${classroom.name} (${classroom.location}) is already booked ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
        );
      }
    }

    const classroomRows = await this.insertSlots(tx, {
      type: BookingType.CLASSROOM,
      classroomId,
      facilityTypeId: null,
      userId: dto.userId,
      seatCount: dto.seatCount,
      reason,
      recurring,
      recurrenceRule: recurring ? (dto.recurrenceRule ?? null) : null,
      slots,
    });
    const linked = await this.attachFacilities(
      tx,
      dto,
      slots,
      classroomRows.map((row) => row.id),
      recurring,
    );
    return [...classroomRows, ...linked];
  }

  /** Facility rows for the same start and end as each classroom occurrence. */
  private async attachFacilities(
    tx: Prisma.TransactionClient,
    dto: CreateBookingDto,
    slots: BookingSlot[],
    classroomBookingIds: string[],
    recurring: boolean,
  ) {
    const facilityIds = [...new Set(dto.facilityTypeIds ?? [])].sort();
    if (facilityIds.length === 0) return [];

    for (const facilityTypeId of facilityIds) {
      await tx.$queryRaw`SELECT id FROM facility_types WHERE id = ${facilityTypeId} FOR UPDATE`;
    }

    const facilities = await tx.facilityType.findMany({
      where: { id: { in: facilityIds } },
      select: {
        id: true,
        name: true,
        availableQuantity: true,
        leadTimeHours: true,
        isActive: true,
      },
    });
    if (facilities.length !== facilityIds.length) {
      throw new NotFoundException('Facility not found');
    }

    for (const facility of facilities) {
      if (!facility.isActive) {
        throw new BadRequestException(`${facility.name} is not available for booking`);
      }
      if (facility.availableQuantity < 1) {
        throw new ConflictException(`No ${facility.name} units are available`);
      }
      const earliest = Date.now() + facility.leadTimeHours * 60 * 60 * 1000;
      if (slots[0].start.getTime() < earliest) {
        throw new BadRequestException(
          `${facility.name} needs more notice than this classroom slot. Book it from Facilities.`,
        );
      }
    }

    const created = [];
    for (const facility of facilities) {
      for (let index = 0; index < slots.length; index += 1) {
        const slot = slots[index];
        const siblings = siblingOverlapCount(slots, index);
        const taken = await tx.booking.count({
          where: {
            status: BookingStatus.CONFIRMED,
            facilityTypeId: facility.id,
            startDateTime: { lt: slot.end },
            endDateTime: { gt: slot.start },
          },
        });
        if (taken + siblings + 1 > facility.availableQuantity) {
          throw new ConflictException(
            `Only ${facility.availableQuantity} ${facility.name} units are available ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
          );
        }
        const row = await tx.booking.create({
          data: {
            type: BookingType.FACILITY,
            classroomId: null,
            facilityTypeId: facility.id,
            linkedClassroomBookingId: classroomBookingIds[index],
            userId: dto.userId,
            seatCount: null,
            startDateTime: slot.start,
            endDateTime: slot.end,
            reason: null,
            status: BookingStatus.CONFIRMED,
            isRecurring: recurring,
            recurrenceRule: recurring ? (dto.recurrenceRule ?? null) : null,
          },
          include: bookingInclude,
        });
        created.push(row);
      }
    }
    return created;
  }

  private async createFacilityBookings(
    tx: Prisma.TransactionClient,
    dto: CreateBookingDto,
    slots: BookingSlot[],
    reason: string | null,
    recurring: boolean,
  ) {
    const facilityTypeId = dto.facilityTypeId as string;
    await tx.$queryRaw`SELECT id FROM facility_types WHERE id = ${facilityTypeId} FOR UPDATE`;

    const facility = await tx.facilityType.findUnique({
      where: { id: facilityTypeId },
      select: {
        id: true,
        name: true,
        availableQuantity: true,
        leadTimeHours: true,
        isActive: true,
      },
    });
    if (!facility) {
      throw new NotFoundException('Facility not found');
    }
    if (!facility.isActive) {
      throw new BadRequestException('This facility is not available for booking');
    }
    if (facility.availableQuantity < 1) {
      throw new ConflictException(`No ${facility.name} units are available`);
    }

    this.assertLeadTime(slots[0], facility.leadTimeHours, facility.name);

    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const siblings = siblingOverlapCount(slots, index);
      const taken = await tx.booking.count({
        where: {
          status: BookingStatus.CONFIRMED,
          facilityTypeId,
          startDateTime: { lt: slot.end },
          endDateTime: { gt: slot.start },
        },
      });
      if (taken + siblings + 1 > facility.availableQuantity) {
        const overlapNote =
          siblings > 0
            ? `${taken} already booked and ${siblings} other repeats in this request overlap`
            : `${taken} already booked`;
        throw new ConflictException(
          `Only ${facility.availableQuantity} ${facility.name} units are available (${overlapNote}) ${formatColombo(slot.start)} – ${formatColombo(slot.end)}`,
        );
      }
    }

    return this.insertSlots(tx, {
      type: BookingType.FACILITY,
      classroomId: null,
      facilityTypeId,
      userId: dto.userId,
      seatCount: null,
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
      userId: string;
      seatCount: number | null;
      reason: string | null;
      recurring: boolean;
      recurrenceRule: RecurrenceRule | null;
      slots: BookingSlot[];
    },
  ) {
    const created = [];
    for (const slot of input.slots) {
      const row = await tx.booking.create({
        data: {
          type: input.type,
          classroomId: input.classroomId,
          facilityTypeId: input.facilityTypeId,
          userId: input.userId,
          seatCount: input.seatCount,
          startDateTime: slot.start,
          endDateTime: slot.end,
          reason: input.reason,
          status: BookingStatus.CONFIRMED,
          isRecurring: input.recurring,
          recurrenceRule: input.recurrenceRule,
        },
        include: bookingInclude,
      });
      created.push(row);
    }
    return created;
  }
}
