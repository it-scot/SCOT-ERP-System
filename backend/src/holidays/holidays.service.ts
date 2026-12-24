import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HolidayAudience,
  ManagedHolidayType,
  Prisma,
  Role,
  StaffType,
} from '@prisma/client';
import { colomboDayBounds } from '../bookings/booking-rules';
import {
  enumerateColomboDateKeys,
  holidayAudiencesForStaffType,
  isTimeOffHolidayType,
} from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import { findStatutoryHoliday, statutoryHolidaysForYear } from '../hr/holidays';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateHolidayDto,
  CreateHolidaysBulkDto,
} from './dto/create-holiday.dto';
import type { FindHolidaysQueryDto } from './dto/find-holidays-query.dto';
import type { HolidayItemDto } from './dto/holiday-item.dto';
import type { SyncSriLankaHolidaysDto } from './dto/sync-sri-lanka-holidays.dto';
import type { UpdateHolidayDto } from './dto/update-holiday.dto';

const holidaySelect = {
  id: true,
  date: true,
  name: true,
  type: true,
  audience: true,
  disableBooking: true,
  note: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: { id: true, fullName: true, firstName: true, lastName: true },
  },
} satisfies Prisma.ManagedHolidaySelect;

@Injectable()
export class HolidaysService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: FindHolidaysQueryDto) {
    const where: Prisma.ManagedHolidayWhereInput = {};
    if (query.from || query.to) {
      if (query.from && query.to && query.from > query.to) {
        throw new BadRequestException('from must be on or before to');
      }
      where.date = {};
      if (query.from) {
        colomboDayBounds(query.from);
        where.date.gte = this.dateOnly(query.from);
      }
      if (query.to) {
        colomboDayBounds(query.to);
        where.date.lte = this.dateOnly(query.to);
      }
    }

    const rows = await this.prisma.managedHoliday.findMany({
      where,
      select: holidaySelect,
      orderBy: [{ date: 'asc' }, { name: 'asc' }],
    });
    return rows.map((row) => this.serialize(row));
  }

  /** Dates in range where booking is closed by an HR holiday (respecting audience). */
  async bookingBlockedDates(
    from: string,
    to: string,
    staffType?: StaffType | null,
  ): Promise<string[]> {
    if (from > to) {
      throw new BadRequestException('from must be on or before to');
    }
    colomboDayBounds(from);
    colomboDayBounds(to);
    const audiences = staffType
      ? holidayAudiencesForStaffType(staffType)
      : undefined;
    const rows = await this.prisma.managedHoliday.findMany({
      where: {
        disableBooking: true,
        ...(audiences ? { audience: { in: audiences } } : {}),
        date: {
          gte: this.dateOnly(from),
          lte: this.dateOnly(to),
        },
      },
      select: { date: true },
      distinct: ['date'],
      orderBy: { date: 'asc' },
    });
    return rows.map((row) => this.dateKey(row.date));
  }

  /**
   * Returns holiday details if `dateKey` blocks campus/HR operations:
   * - any ManagedHoliday matching `staffType` with `disableBooking: true`
   * - any non-EVENT ManagedHoliday matching `staffType` (when `blockAllHolidays` is true)
   * - any Sri Lanka statutory holiday (when `blockAllHolidays` is true)
   */
  async findHolidayForDate(
    dateKey: string,
    options?: { staffType?: StaffType | null; includeAllHolidays?: boolean },
  ): Promise<{ name: string; disableBooking: boolean; type: string } | null> {
    const audiences = holidayAudiencesForStaffType(options?.staffType);
    const rows = await this.prisma.managedHoliday.findMany({
      where: {
        date: this.dateOnly(dateKey),
        audience: { in: audiences },
      },
      select: { name: true, type: true, disableBooking: true },
      orderBy: [{ disableBooking: 'desc' }, { name: 'asc' }],
    });

    const bookingClosed = rows.find((row) => row.disableBooking);
    if (bookingClosed) {
      return {
        name: bookingClosed.name,
        disableBooking: true,
        type: bookingClosed.type,
      };
    }

    if (options?.includeAllHolidays) {
      const timeOff = rows.find((row) => isTimeOffHolidayType(row.type));
      if (timeOff) {
        return {
          name: timeOff.name,
          disableBooking: false,
          type: timeOff.type,
        };
      }
      const statutory = findStatutoryHoliday(this.dateOnly(dateKey));
      if (statutory) {
        return {
          name: statutory.name,
          disableBooking: false,
          type: 'STATUTORY',
        };
      }
    }

    return null;
  }

  /** Sync Sri Lanka public & Poya holidays for `year` into managed_holidays, skipping existing dates. */
  async syncSriLankaHolidays(dto: SyncSriLankaHolidaysDto) {
    if (dto.actorRole !== Role.HR && dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only HR or DI can sync Sri Lanka holidays');
    }
    const entries = statutoryHolidaysForYear(dto.year);
    if (entries.length === 0) {
      throw new BadRequestException(
        `No Sri Lanka public holiday calendar data available for ${dto.year}`,
      );
    }

    const start = this.dateOnly(`${dto.year}-01-01`);
    const end = this.dateOnly(`${dto.year}-12-31`);
    const existing = await this.prisma.managedHoliday.findMany({
      where: { date: { gte: start, lte: end } },
      select: { date: true },
    });
    const existingKeys = new Set(existing.map((row) => this.dateKey(row.date)));

    const toInsert = entries.filter((entry) => !existingKeys.has(entry.date));
    if (toInsert.length > 0) {
      await this.prisma.managedHoliday.createMany({
        data: toInsert.map((entry) => ({
          date: this.dateOnly(entry.date),
          name: entry.name,
          type: ManagedHolidayType.PUBLIC_HOLIDAY,
          audience: HolidayAudience.ALL_STAFF,
          disableBooking: false,
          note: 'Synced from Sri Lanka public holiday calendar',
          createdById: dto.actorUserId,
        })),
      });
    }

    return {
      year: dto.year,
      total: entries.length,
      added: toInsert.length,
      skipped: entries.length - toInsert.length,
    };
  }

  async assertSlotsBookable(starts: Date[], staffType?: StaffType | null) {
    if (starts.length === 0) return;
    const keys = [
      ...new Set(starts.map((start) => this.instantDateKey(start))),
    ].sort();
    const from = keys[0];
    const to = keys[keys.length - 1];
    const blocked = new Set(
      await this.bookingBlockedDates(from, to, staffType),
    );
    const hit = keys.find((key) => blocked.has(key));
    if (!hit) return;
    throw new BadRequestException(
      `Bookings are closed on ${hit} (campus holiday). Choose another day.`,
    );
  }

  /** Checks every calendar day touched by `[slot.start, slot.end)` against booking-closed holidays. */
  async assertRangesBookable(
    slots: Array<{ start: Date; end: Date }>,
    staffType?: StaffType | null,
  ) {
    if (slots.length === 0) return;
    const keys = [
      ...new Set(
        slots.flatMap((slot) => enumerateColomboDateKeys(slot.start, slot.end)),
      ),
    ].sort();
    if (keys.length === 0) return;
    const blocked = new Set(
      await this.bookingBlockedDates(keys[0], keys[keys.length - 1], staffType),
    );
    const hit = keys.find((key) => blocked.has(key));
    if (!hit) return;
    throw new BadRequestException(
      `Bookings are closed on ${hit} (campus holiday). Choose another day.`,
    );
  }

  async create(dto: CreateHolidayDto) {
    this.assertHr(dto.actorRole);
    await this.assertHrUser(dto.actorUserId);
    this.assertValidItem(dto);
    const row = await this.prisma.managedHoliday.create({
      data: {
        date: this.dateOnly(dto.date),
        name: dto.name,
        type: dto.type,
        audience: dto.audience ?? HolidayAudience.ALL_STAFF,
        disableBooking: dto.disableBooking,
        note: dto.note ?? null,
        createdById: dto.actorUserId,
      },
      select: holidaySelect,
    });
    return this.serialize(row);
  }

  async createBulk(dto: CreateHolidaysBulkDto) {
    this.assertHr(dto.actorRole);
    await this.assertHrUser(dto.actorUserId);
    if (!dto.holidays?.length) {
      throw new BadRequestException('Add at least one holiday');
    }
    for (const item of dto.holidays) this.assertValidItem(item);

    const created = await this.prisma.$transaction(
      dto.holidays.map((item) =>
        this.prisma.managedHoliday.create({
          data: {
            date: this.dateOnly(item.date),
            name: item.name,
            type: item.type,
            audience: item.audience ?? HolidayAudience.ALL_STAFF,
            disableBooking: item.disableBooking,
            note: item.note ?? null,
            createdById: dto.actorUserId,
          },
          select: holidaySelect,
        }),
      ),
    );
    return created.map((row) => this.serialize(row));
  }

  async update(id: string, dto: UpdateHolidayDto) {
    this.assertHr(dto.actorRole);
    await this.assertHrUser(dto.actorUserId);
    const existing = await this.requireOwned(id, dto.actorUserId);

    if (dto.date) colomboDayBounds(dto.date);
    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Name is required');
    }

    const row = await this.prisma.managedHoliday.update({
      where: { id: existing.id },
      data: {
        ...(dto.date ? { date: this.dateOnly(dto.date) } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.audience !== undefined ? { audience: dto.audience } : {}),
        ...(dto.disableBooking !== undefined
          ? { disableBooking: dto.disableBooking }
          : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
      },
      select: holidaySelect,
    });
    return this.serialize(row);
  }

  async remove(id: string, actorRole: Role, actorUserId: string) {
    this.assertHr(actorRole);
    await this.assertHrUser(actorUserId);
    const existing = await this.requireOwned(id, actorUserId);
    await this.prisma.managedHoliday.delete({ where: { id: existing.id } });
    return { ok: true };
  }

  private assertValidItem(item: HolidayItemDto) {
    colomboDayBounds(item.date);
    if (!item.name?.trim()) {
      throw new BadRequestException('Name is required');
    }
    if (!Object.values(ManagedHolidayType).includes(item.type)) {
      throw new BadRequestException('Invalid holiday type');
    }
  }

  private assertHr(actorRole?: Role) {
    if (actorRole !== Role.HR) {
      throw new ForbiddenException('Only HR can manage campus holidays');
    }
  }

  private async assertHrUser(actorUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.role !== Role.HR) {
      throw new ForbiddenException('Only HR can manage campus holidays');
    }
  }

  private async requireOwned(id: string, actorUserId: string) {
    const row = await this.prisma.managedHoliday.findUnique({
      where: { id },
      select: { id: true, createdById: true, type: true },
    });
    if (!row) throw new NotFoundException('Holiday not found');
    // Allow any HR user to edit/delete synced public/statutory holidays as well as their own rows.
    const isSyncedHoliday =
      row.type === ManagedHolidayType.PUBLIC_HOLIDAY ||
      row.type === ManagedHolidayType.STATUTORY;
    if (row.createdById !== actorUserId && !isSyncedHoliday) {
      throw new ForbiddenException(
        'You can only edit or delete holidays you added',
      );
    }
    return row;
  }

  /** Store calendar days as UTC midnight so @db.Date keeps the YYYY-MM-DD key. */
  private dateOnly(date: string) {
    return new Date(`${date}T00:00:00.000Z`);
  }

  private dateKey(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private instantDateKey(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private serialize(
    row: Prisma.ManagedHolidayGetPayload<{ select: typeof holidaySelect }>,
  ) {
    return {
      id: row.id,
      date: this.dateKey(row.date),
      name: row.name,
      type: row.type,
      audience: row.audience,
      disableBooking: row.disableBooking,
      note: row.note,
      createdById: row.createdById,
      createdByName: formatPersonName(row.createdBy),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
