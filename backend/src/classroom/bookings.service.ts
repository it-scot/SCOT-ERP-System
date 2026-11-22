import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ClassroomBookingLogAction,
  ClassroomBookingStatus,
  ClassroomRecurrenceFreq,
  EmploymentStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { writeClassroomBookingLogs } from './classroom-activity-log';
import {
  assertFacilities,
  assertTimeRange,
  earliestBookableDate,
  expandRecurrenceDates,
  formatDateOnly,
  isDateFrozen,
  parseDateOnly,
  parseTimeToMinutes,
  timesOverlap,
  todayInColombo,
  addUtcDays,
  utcWeekday,
} from './classroom-rules';
import { notifyClassroomStakeholders } from './classroom-notify';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { FindActivityLogsQueryDto } from './dto/find-activity-logs-query.dto';
import {
  ClassroomCalendarScope,
  FindAllBookingsQueryDto,
  FindCalendarQueryDto,
  FindDepartmentBookingsQueryDto,
  FindMyBookingsQueryDto,
  FindTimelineQueryDto,
  FindUtilizationQueryDto,
  FindWeekendQueryDto,
} from './dto/find-bookings-query.dto';

const PERSON_SELECT = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  employeeId: true,
  email: true,
  role: true,
  departmentId: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

const BOOKING_INCLUDE = {
  rooms: {
    include: {
      room: true,
    },
  },
  booker: {
    select: PERSON_SELECT,
  },
  inChargeUser: {
    select: PERSON_SELECT,
  },
  department: { select: { id: true, name: true, code: true } },
  cancelledBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      role: true,
    },
  },
} satisfies Prisma.ClassroomBookingInclude;

const VIEW_ALL_ROLES = new Set<Role>([
  Role.ADMIN_LOGISTICS,
  Role.DI,
  Role.HR,
  Role.COO,
]);

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async resolveBooker(bookerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: bookerId },
      select: {
        id: true,
        role: true,
        departmentId: true,
        status: true,
        isSystemAdmin: true,
        department: { select: { id: true, name: true, code: true } },
      },
    });
    if (!user) throw new NotFoundException('Booker not found.');
    if (
      user.status === 'RESIGNED' ||
      user.status === 'TERMINATED'
    ) {
      throw new BadRequestException('Inactive staff cannot book rooms.');
    }
    if (!user.departmentId) {
      throw new BadRequestException(
        'You must belong to a department to book a classroom.',
      );
    }
    return user as typeof user & { departmentId: string };
  }

  private assertCanViewAll(role: Role) {
    if (!VIEW_ALL_ROLES.has(role)) {
      throw new ForbiddenException('Not allowed to view all bookings.');
    }
  }

  private assertCanOverrideFreeze(role?: Role) {
    if (role !== Role.ADMIN_LOGISTICS && role !== Role.DI) {
      throw new ForbiddenException(
        'Only Admin & Logistics or DI can override the Friday freeze.',
      );
    }
  }

  async create(dto: CreateBookingDto) {
    const booker = await this.resolveBooker(dto.bookerId);
    const { start, end } = assertTimeRange(dto.startTime, dto.endTime);
    const facilities = dto.facilities ?? [];
    assertFacilities(facilities, dto.facilitiesOther, dto.generatorReason);

    const inChargeOther = dto.inChargeOther?.trim() || null;
    let inChargeUserId: string | null = null;
    if (inChargeOther) {
      if (inChargeOther.length < 2) {
        throw new BadRequestException(
          'In charge name must be at least 2 characters.',
        );
      }
      inChargeUserId = null;
    } else if (dto.inChargeUserId?.trim()) {
      const inCharge = await this.prisma.user.findFirst({
        where: {
          id: dto.inChargeUserId.trim(),
          isSystemAdmin: false,
          status: {
            notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
          },
        },
        select: { id: true },
      });
      if (!inCharge) {
        throw new BadRequestException('Selected in-charge staff member is invalid.');
      }
      inChargeUserId = inCharge.id;
    } else {
      inChargeUserId = booker.id;
    }

    const generatorReason = facilities.includes('GENERATOR')
      ? dto.generatorReason!.trim()
      : null;

    const date = parseDateOnly(dto.date, 'date');
    const earliest = earliestBookableDate();
    if (date.getTime() < earliest.getTime()) {
      throw new BadRequestException(
        `Bookings require at least 2 days' notice. Earliest date: ${formatDateOnly(earliest)}.`,
      );
    }

    const frozen = isDateFrozen(date);
    if (frozen) {
      const reason = dto.freezeOverrideReason?.trim();
      if (!reason) {
        throw new BadRequestException(
          'Saturday and Sunday of this weekend are frozen (Friday 2:30 PM Asia/Colombo). Admin/DI may override with a reason.',
        );
      }
      this.assertCanOverrideFreeze(dto.actorRole);
    }

    const roomIds = [...new Set(dto.roomIds)];
    const rooms = await this.prisma.classroomRoom.findMany({
      where: { id: { in: roomIds }, isActive: true },
    });
    if (rooms.length !== roomIds.length) {
      throw new BadRequestException('One or more rooms are invalid or inactive.');
    }

    const maxCapacity = Math.max(...rooms.map((r) => r.capacity));
    if (dto.seats > maxCapacity && rooms.length === 1) {
      throw new BadRequestException(
        `Seats (${dto.seats}) exceed room capacity (${maxCapacity}).`,
      );
    }
    const totalCapacity = rooms.reduce((sum, r) => sum + r.capacity, 0);
    if (dto.seats > totalCapacity) {
      throw new BadRequestException(
        `Seats (${dto.seats}) exceed combined room capacity (${totalCapacity}).`,
      );
    }

    const freq = dto.recurrenceFreq ?? ClassroomRecurrenceFreq.NONE;
    const count =
      freq === ClassroomRecurrenceFreq.NONE ? 1 : (dto.recurrenceCount ?? 1);
    const dates = expandRecurrenceDates(date, freq, count);

    for (const occurrence of dates) {
      if (occurrence.getTime() < earliest.getTime()) {
        throw new BadRequestException(
          `Recurring date ${formatDateOnly(occurrence)} is within the 2-day lead time.`,
        );
      }
      if (isDateFrozen(occurrence) && !dto.freezeOverrideReason?.trim()) {
        throw new BadRequestException(
          `Recurring date ${formatDateOnly(occurrence)} falls on a frozen weekend. Provide a freeze override reason (Admin/DI).`,
        );
      }
      if (isDateFrozen(occurrence)) {
        this.assertCanOverrideFreeze(dto.actorRole);
      }
    }

    await this.assertNoOverlaps(roomIds, dates, dto.startTime, dto.endTime, start, end);

    const groupId =
      freq === ClassroomRecurrenceFreq.NONE ? null : randomUUID();
    const overrideReason = frozen || dates.some((d) => isDateFrozen(d))
      ? dto.freezeOverrideReason!.trim()
      : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      for (let i = 0; i < dates.length; i++) {
        const occurrence = dates[i]!;
        const booking = await tx.classroomBooking.create({
          data: {
            bookerId: booker.id,
            departmentId: booker.departmentId,
            date: occurrence,
            startTime: dto.startTime,
            endTime: dto.endTime,
            seats: dto.seats,
            reason: dto.reason.trim(),
            program: dto.program,
            facilities,
            facilitiesOther: facilities.includes('OTHER')
              ? dto.facilitiesOther!.trim()
              : null,
            generatorReason,
            inChargeUserId,
            inChargeOther,
            status: ClassroomBookingStatus.CONFIRMED,
            recurrenceFreq: freq,
            recurrenceGroupId: groupId,
            recurrenceIndex: i,
            freezeOverrideReason: isDateFrozen(occurrence)
              ? overrideReason
              : null,
            rooms: {
              create: roomIds.map((roomId) => ({ roomId })),
            },
          },
          include: BOOKING_INCLUDE,
        });

        if (isDateFrozen(occurrence) && overrideReason && dto.actorRole) {
          await tx.classroomFreezeOverride.create({
            data: {
              bookingId: booking.id,
              actorId: dto.bookerId,
              reason: overrideReason,
              targetDate: occurrence,
            },
          });
        }

        await writeClassroomBookingLogs(tx, {
          action: ClassroomBookingLogAction.CREATED,
          performedById: dto.bookerId,
          booking,
        });

        rows.push(booking);
      }
      return rows;
    });

    const first = created[0]!;
    const note =
      created.length > 1
        ? `${created.length} occurrences in this series`
        : undefined;
    try {
      await notifyClassroomStakeholders(
        this.prisma,
        this.notifications,
        first,
        NotificationType.CLASSROOM_BOOKED,
        'Booked',
        note,
      );
    } catch {
      // Booking succeeded; notification failure must not roll it back.
    }

    return created.length === 1 ? created[0] : created;
  }

  private async assertNoOverlaps(
    roomIds: string[],
    dates: Date[],
    startTime: string,
    endTime: string,
    startMin: number,
    endMin: number,
    excludeBookingIds: string[] = [],
  ) {
    const existing = await this.prisma.classroomBooking.findMany({
      where: {
        status: ClassroomBookingStatus.CONFIRMED,
        date: { in: dates },
        ...(excludeBookingIds.length
          ? { id: { notIn: excludeBookingIds } }
          : {}),
        rooms: { some: { roomId: { in: roomIds } } },
      },
      include: {
        rooms: { include: { room: true } },
      },
    });

    for (const booking of existing) {
      const bStart = parseTimeToMinutes(booking.startTime);
      const bEnd = parseTimeToMinutes(booking.endTime);
      if (!timesOverlap(startMin, endMin, bStart, bEnd)) continue;

      const clashRooms = booking.rooms
        .filter((r) => roomIds.includes(r.roomId))
        .map((r) => `${r.room.building} · ${r.room.name}`);
      if (clashRooms.length === 0) continue;

      throw new BadRequestException(
        `Room conflict on ${formatDateOnly(booking.date)} ${booking.startTime}–${booking.endTime}: ${clashRooms.join(', ')}.`,
      );
    }

    // Silence unused for future edit flow
    void startTime;
    void endTime;
  }

  async findMine(query: FindMyBookingsQueryDto) {
    if (query.bookerId && query.bookerId !== query.userId) {
      return [];
    }
    const where: Prisma.ClassroomBookingWhereInput = {
      bookerId: query.userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.roomId
        ? { rooms: { some: { roomId: query.roomId } } }
        : {}),
      ...this.dateRange(query.from, query.to),
    };
    return this.prisma.classroomBooking.findMany({
      where,
      include: BOOKING_INCLUDE,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findDepartment(query: FindDepartmentBookingsQueryDto) {
    const hod = await this.prisma.user.findUnique({
      where: { id: query.hodUserId },
      select: { id: true, role: true, departmentId: true },
    });
    if (!hod) throw new NotFoundException('HOD not found.');
    if (hod.role !== Role.HOD && hod.role !== Role.COO) {
      // Allow department head style: must be HOD for Phase 1
      throw new ForbiddenException('Only HOD can view department bookings.');
    }
    if (!hod.departmentId) {
      throw new BadRequestException('HOD has no department.');
    }

    return this.prisma.classroomBooking.findMany({
      where: {
        departmentId: hod.departmentId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.bookerId ? { bookerId: query.bookerId } : {}),
        ...(query.roomId
          ? { rooms: { some: { roomId: query.roomId } } }
          : {}),
        ...this.dateRange(query.from, query.to),
      },
      include: BOOKING_INCLUDE,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findAll(query: FindAllBookingsQueryDto) {
    this.assertCanViewAll(query.actorRole);
    return this.prisma.classroomBooking.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.bookerId ? { bookerId: query.bookerId } : {}),
        ...(query.roomId
          ? { rooms: { some: { roomId: query.roomId } } }
          : {}),
        ...this.dateRange(query.from, query.to),
      },
      include: BOOKING_INCLUDE,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findCalendar(query: FindCalendarQueryDto) {
    const from = new Date(Date.UTC(query.year, query.month - 1, 1));
    const to = new Date(Date.UTC(query.year, query.month, 0)); // last day of month

    const actor = await this.prisma.user.findUnique({
      where: { id: query.actorUserId },
      select: { id: true, role: true, departmentId: true },
    });
    if (!actor) throw new NotFoundException('User not found.');

    const scope = query.scope ?? ClassroomCalendarScope.ALL;

    const where: Prisma.ClassroomBookingWhereInput = {
      status: ClassroomBookingStatus.CONFIRMED,
      date: { gte: from, lte: to },
      ...(query.roomId ? { rooms: { some: { roomId: query.roomId } } } : {}),
    };

    if (scope === ClassroomCalendarScope.MINE) {
      where.bookerId = actor.id;
    } else if (scope === ClassroomCalendarScope.DEPARTMENT) {
      const departmentId = query.departmentId ?? actor.departmentId;
      if (!departmentId) {
        throw new BadRequestException(
          'Department filter requires a department.',
        );
      }
      where.departmentId = departmentId;
    } else if (query.departmentId) {
      // ALL scope with optional department refine
      where.departmentId = query.departmentId;
    }

    return this.prisma.classroomBooking.findMany({
      where,
      include: BOOKING_INCLUDE,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    const booking = await this.prisma.classroomBooking.findUnique({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    if (!booking) throw new NotFoundException('Booking not found.');

    // Campus calendar is shared — any authenticated actor may view confirmed bookings.
    if (booking.status === ClassroomBookingStatus.CONFIRMED) return booking;
    if (VIEW_ALL_ROLES.has(actorRole)) return booking;
    if (booking.bookerId === actorUserId) return booking;

    if (actorRole === Role.HOD) {
      const hod = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { departmentId: true },
      });
      if (hod?.departmentId && hod.departmentId === booking.departmentId) {
        return booking;
      }
    }

    throw new ForbiddenException('Not allowed to view this booking.');
  }

  async cancel(id: string, dto: CancelBookingDto) {
    const booking = await this.prisma.classroomBooking.findUnique({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    if (!booking) throw new NotFoundException('Booking not found.');
    if (booking.status === ClassroomBookingStatus.CANCELLED) {
      throw new BadRequestException('Booking is already cancelled.');
    }

    const isOwn = booking.bookerId === dto.actorUserId;
    let allowed = isOwn;

    if (!allowed && dto.actorRole === Role.DI) {
      allowed = true;
    }

    if (!allowed && dto.actorRole === Role.HOD) {
      const hod = await this.prisma.user.findUnique({
        where: { id: dto.actorUserId },
        select: { departmentId: true, role: true },
      });
      if (hod?.departmentId && hod.departmentId === booking.departmentId) {
        allowed = true;
      }
    }

    if (!allowed) {
      throw new ForbiddenException('Not allowed to cancel this booking.');
    }

    const reason = dto.reason?.trim() ?? '';
    if (reason.length < 3) {
      throw new BadRequestException(
        'A cancellation reason is required (at least 3 characters).',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.classroomBooking.update({
        where: { id },
        data: {
          status: ClassroomBookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelledById: dto.actorUserId,
          cancelReason: reason,
        },
        include: BOOKING_INCLUDE,
      });

      await writeClassroomBookingLogs(tx, {
        action: ClassroomBookingLogAction.CANCELLED,
        performedById: dto.actorUserId,
        booking: row,
      });

      return row;
    });

    try {
      await notifyClassroomStakeholders(
        this.prisma,
        this.notifications,
        updated,
        NotificationType.CLASSROOM_CANCELLED,
        'Cancelled',
      );
    } catch {
      // Cancellation succeeded; notification failure must not roll it back.
    }

    return updated;
  }

  async findActivityLogs(query: FindActivityLogsQueryDto) {
    if (query.actorRole !== Role.DI) {
      throw new ForbiddenException(
        'Only DI can view the classroom activity log.',
      );
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const where: Prisma.ClassroomBookingLogWhereInput = {};

    if (query.action) where.action = query.action;
    if (query.roomId) where.roomId = query.roomId;
    if (query.departmentId) where.departmentId = query.departmentId;
    if (query.userId) where.performedById = query.userId;

    if (query.from || query.to) {
      where.createdAt = {};
      if (query.from) {
        where.createdAt.gte = parseDateOnly(query.from, 'from');
      }
      if (query.to) {
        const end = parseDateOnly(query.to, 'to');
        // Inclusive end-of-day in UTC date-only terms (+1 day exclusive)
        where.createdAt.lt = addUtcDays(end, 1);
      }
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.classroomBookingLog.findMany({
        where,
        include: {
          performedBy: {
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
              employeeId: true,
              role: true,
              departmentId: true,
              department: { select: { id: true, name: true, code: true } },
            },
          },
          room: {
            select: { id: true, building: true, name: true },
          },
          department: {
            select: { id: true, name: true, code: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.classroomBookingLog.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /** Sat/Sun of the "current" weekend (upcoming if Mon–Fri, this weekend if Sat/Sun). */
  weekendDates(now = new Date()) {
    const today = todayInColombo(now);
    const dow = utcWeekday(today); // 0=Sun … 6=Sat
    let saturday: Date;
    let sunday: Date;
    if (dow === 0) {
      saturday = addUtcDays(today, -1);
      sunday = today;
    } else if (dow === 6) {
      saturday = today;
      sunday = addUtcDays(today, 1);
    } else {
      // Mon=1 … Fri=5 → upcoming weekend
      saturday = addUtcDays(today, 6 - dow);
      sunday = addUtcDays(saturday, 1);
    }
    return { saturday, sunday };
  }

  async findWeekend(query: FindWeekendQueryDto) {
    if (query.actorRole !== Role.DI && query.actorRole !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only DI or Admin & Logistics can view weekend classroom bookings.',
      );
    }
    const { saturday, sunday } = this.weekendDates();
    const bookings = await this.prisma.classroomBooking.findMany({
      where: {
        status: ClassroomBookingStatus.CONFIRMED,
        date: { in: [saturday, sunday] },
      },
      include: BOOKING_INCLUDE,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    return {
      saturday: formatDateOnly(saturday),
      sunday: formatDateOnly(sunday),
      bookings,
      byDate: {
        [formatDateOnly(saturday)]: bookings.filter(
          (b) => formatDateOnly(b.date) === formatDateOnly(saturday),
        ),
        [formatDateOnly(sunday)]: bookings.filter(
          (b) => formatDateOnly(b.date) === formatDateOnly(sunday),
        ),
      },
    };
  }

  async findTimeline(query: FindTimelineQueryDto) {
    const date = parseDateOnly(query.date, 'date');
    const actor = await this.prisma.user.findUnique({
      where: { id: query.actorUserId },
      select: { id: true, role: true, departmentId: true },
    });
    if (!actor) throw new NotFoundException('User not found.');

    const where: Prisma.ClassroomBookingWhereInput = {
      status: ClassroomBookingStatus.CONFIRMED,
      date,
    };

    // Campus-wide room timeline is visible to all roles (view-only).
    // Optional departmentId narrows which bookings appear on the Gantt.
    if (query.departmentId) {
      where.departmentId = query.departmentId;
    }

    const [rooms, bookings] = await Promise.all([
      this.prisma.classroomRoom.findMany({
        where: { isActive: true },
        orderBy: [{ building: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.classroomBooking.findMany({
        where,
        include: BOOKING_INCLUDE,
        orderBy: [{ startTime: 'asc' }],
      }),
    ]);

    const rows = rooms.map((room) => ({
      room,
      bookings: bookings.filter((b) =>
        b.rooms.some((link) => link.roomId === room.id),
      ),
    }));

    return {
      date: formatDateOnly(date),
      rooms: rows,
      bookings,
    };
  }

  private dateRange(from?: string, to?: string): Prisma.ClassroomBookingWhereInput {
    if (!from && !to) return {};
    return {
      date: {
        ...(from ? { gte: parseDateOnly(from, 'from') } : {}),
        ...(to ? { lte: parseDateOnly(to, 'to') } : {}),
      },
    };
  }

  /**
   * Room utilization for Admin / DI / HR / COO.
   * Available window per room-day: 08:00–18:00 (10h).
   */
  async findUtilization(query: FindUtilizationQueryDto) {
    this.assertCanViewAll(query.actorRole);

    const from = parseDateOnly(query.from, 'from');
    const to = parseDateOnly(query.to, 'to');
    if (to.getTime() < from.getTime()) {
      throw new BadRequestException('`to` must be on or after `from`.');
    }

    const DAY_START = 8 * 60;
    const DAY_END = 18 * 60;
    const HOURS_PER_DAY = (DAY_END - DAY_START) / 60;
    const dayCount =
      Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;

    const [rooms, bookings] = await Promise.all([
      this.prisma.classroomRoom.findMany({
        where: { isActive: true },
        orderBy: [{ building: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.classroomBooking.findMany({
        where: {
          status: ClassroomBookingStatus.CONFIRMED,
          date: { gte: from, lte: to },
        },
        include: {
          rooms: { select: { roomId: true } },
          department: { select: { id: true, name: true, code: true } },
        },
      }),
    ]);

    const availableHoursPerRoom = dayCount * HOURS_PER_DAY;
    const roomBooked = new Map<string, { hours: number; bookings: number }>();
    for (const room of rooms) {
      roomBooked.set(room.id, { hours: 0, bookings: 0 });
    }

    const deptBooked = new Map<
      string,
      { name: string; code: string | null; hours: number; bookings: number }
    >();
    const hourBooked = new Map<number, number>();
    for (let h = 8; h < 18; h++) hourBooked.set(h, 0);

    const clipHours = (startMin: number, endMin: number) => {
      const start = Math.max(startMin, DAY_START);
      const end = Math.min(endMin, DAY_END);
      if (end <= start) return 0;
      return (end - start) / 60;
    };

    for (const booking of bookings) {
      const startMin = parseTimeToMinutes(booking.startTime);
      const endMin = parseTimeToMinutes(booking.endTime);
      const hours = clipHours(startMin, endMin);
      if (hours <= 0) continue;

      const roomLinks = booking.rooms.filter((r) => roomBooked.has(r.roomId));
      for (const link of roomLinks) {
        const row = roomBooked.get(link.roomId)!;
        row.hours += hours;
        row.bookings += 1;
      }

      const dept = deptBooked.get(booking.departmentId) ?? {
        name: booking.department.name,
        code: booking.department.code,
        hours: 0,
        bookings: 0,
      };
      dept.hours += hours * Math.max(1, roomLinks.length);
      dept.bookings += 1;
      deptBooked.set(booking.departmentId, dept);

      // Peak-hour buckets: overlap minutes of this booking with each hour slot
      for (let h = 8; h < 18; h++) {
        const slotStart = h * 60;
        const slotEnd = slotStart + 60;
        const overlapStart = Math.max(startMin, slotStart, DAY_START);
        const overlapEnd = Math.min(endMin, slotEnd, DAY_END);
        if (overlapEnd > overlapStart) {
          const slotHours =
            ((overlapEnd - overlapStart) / 60) * Math.max(1, roomLinks.length);
          hourBooked.set(h, (hourBooked.get(h) ?? 0) + slotHours);
        }
      }
    }

    const roomRows = rooms.map((room) => {
      const stats = roomBooked.get(room.id) ?? { hours: 0, bookings: 0 };
      const utilizationPct =
        availableHoursPerRoom > 0
          ? Math.round((stats.hours / availableHoursPerRoom) * 1000) / 10
          : 0;
      return {
        roomId: room.id,
        building: room.building,
        name: room.name,
        capacity: room.capacity,
        bookedHours: Math.round(stats.hours * 10) / 10,
        availableHours: availableHoursPerRoom,
        utilizationPct,
        bookingCount: stats.bookings,
      };
    });

    const sortedByUtil = [...roomRows].sort(
      (a, b) => b.utilizationPct - a.utilizationPct,
    );
    const mostUsed = sortedByUtil.slice(0, 5);
    const leastUsed = [...sortedByUtil].reverse().slice(0, 5);
    const underUtilized = roomRows
      .filter((r) => r.utilizationPct < 20)
      .sort((a, b) => a.utilizationPct - b.utilizationPct);

    const totalBookedHours = roomRows.reduce((s, r) => s + r.bookedHours, 0);
    const totalAvailableHours = rooms.length * availableHoursPerRoom;
    const utilizationPct =
      totalAvailableHours > 0
        ? Math.round((totalBookedHours / totalAvailableHours) * 1000) / 10
        : 0;

    const totalDeptHours = [...deptBooked.values()].reduce(
      (s, d) => s + d.hours,
      0,
    );
    const departments = [...deptBooked.entries()]
      .map(([departmentId, d]) => ({
        departmentId,
        name: d.name,
        code: d.code,
        bookedHours: Math.round(d.hours * 10) / 10,
        bookingCount: d.bookings,
        sharePct:
          totalDeptHours > 0
            ? Math.round((d.hours / totalDeptHours) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.bookedHours - a.bookedHours);

    const peakHours = [...hourBooked.entries()]
      .map(([hour, hours]) => ({
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        bookedHours: Math.round(hours * 10) / 10,
      }))
      .sort((a, b) => a.hour - b.hour);

    const peakHour = [...peakHours].sort(
      (a, b) => b.bookedHours - a.bookedHours,
    )[0];

    return {
      from: formatDateOnly(from),
      to: formatDateOnly(to),
      dayCount,
      hoursPerDay: HOURS_PER_DAY,
      summary: {
        roomCount: rooms.length,
        bookingCount: bookings.length,
        bookedHours: Math.round(totalBookedHours * 10) / 10,
        availableHours: totalAvailableHours,
        utilizationPct,
        peakHourLabel: peakHour && peakHour.bookedHours > 0 ? peakHour.label : null,
      },
      rooms: roomRows,
      mostUsed,
      leastUsed,
      underUtilized,
      departments,
      peakHours,
    };
  }
}
