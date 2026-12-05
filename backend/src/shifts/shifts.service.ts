import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, ShiftStaffType, StaffType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateShiftDto } from './dto/create-shift.dto';
import { FindShiftsQueryDto } from './dto/find-shifts-query.dto';
import { UpdateShiftDto } from './dto/update-shift.dto';

const shiftSelect = {
  id: true,
  name: true,
  startTime: true,
  endTime: true,
  offDays: true,
  staffType: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
} satisfies Prisma.ShiftSelect;

export function shiftCompatibleWithStaffType(
  shiftAudience: ShiftStaffType,
  staffType: StaffType,
): boolean {
  if (shiftAudience === ShiftStaffType.BOTH) return true;
  if (shiftAudience === ShiftStaffType.ACADEMIC) {
    return staffType === StaffType.ACADEMIC;
  }
  return staffType === StaffType.NON_ACADEMIC;
}

@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: FindShiftsQueryDto) {
    const where: Prisma.ShiftWhereInput = {};

    if (query.activeOnly) {
      where.isActive = true;
    }

    if (query.forStaffType) {
      where.OR = [
        { staffType: ShiftStaffType.BOTH },
        {
          staffType:
            query.forStaffType === StaffType.ACADEMIC
              ? ShiftStaffType.ACADEMIC
              : ShiftStaffType.NON_ACADEMIC,
        },
      ];
    } else if (query.staffType) {
      where.staffType = query.staffType;
    }

    return this.prisma.shift.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: shiftSelect,
    });
  }

  async findOne(id: string) {
    const shift = await this.prisma.shift.findUnique({
      where: { id },
      select: shiftSelect,
    });
    if (!shift) throw new NotFoundException('Shift not found');
    return shift;
  }

  async create(dto: CreateShiftDto) {
    this.assertHr(dto.actorRole);
    this.assertTimes(dto.startTime, dto.endTime);
    const name = dto.name.trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Shift name is required');

    try {
      return await this.prisma.shift.create({
        data: {
          name,
          startTime: dto.startTime,
          endTime: dto.endTime,
          offDays: dto.offDays ?? [],
          staffType: dto.staffType,
          isActive: dto.isActive ?? true,
        },
        select: shiftSelect,
      });
    } catch (error) {
      this.rethrowUnique(error, name);
      throw error;
    }
  }

  async update(id: string, dto: UpdateShiftDto) {
    this.assertHr(dto.actorRole);
    await this.findOne(id);

    const startTime = dto.startTime;
    const endTime = dto.endTime;
    if (startTime !== undefined || endTime !== undefined) {
      const existing = await this.prisma.shift.findUnique({
        where: { id },
        select: { startTime: true, endTime: true },
      });
      this.assertTimes(
        startTime ?? existing!.startTime,
        endTime ?? existing!.endTime,
      );
    }

    const data: Prisma.ShiftUpdateInput = {};
    if (dto.name !== undefined) {
      const name = dto.name.trim().replace(/\s+/g, ' ');
      if (!name) throw new BadRequestException('Shift name is required');
      data.name = name;
    }
    if (startTime !== undefined) data.startTime = startTime;
    if (endTime !== undefined) data.endTime = endTime;
    if (dto.offDays !== undefined) data.offDays = dto.offDays;
    if (dto.staffType !== undefined) data.staffType = dto.staffType;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    try {
      return await this.prisma.shift.update({
        where: { id },
        data,
        select: shiftSelect,
      });
    } catch (error) {
      if (dto.name) this.rethrowUnique(error, dto.name);
      throw error;
    }
  }

  /** Resolve a default active shift for CSV import / backfill. */
  async defaultShiftIdFor(staffType: StaffType): Promise<string | null> {
    const preferredName =
      staffType === StaffType.ACADEMIC
        ? 'Academic 8:30-5:30'
        : 'Standard 8-5';
    const preferred = await this.prisma.shift.findFirst({
      where: {
        isActive: true,
        name: preferredName,
        OR: [
          { staffType: ShiftStaffType.BOTH },
          {
            staffType:
              staffType === StaffType.ACADEMIC
                ? ShiftStaffType.ACADEMIC
                : ShiftStaffType.NON_ACADEMIC,
          },
        ],
      },
      select: { id: true },
    });
    if (preferred) return preferred.id;

    const fallback = await this.prisma.shift.findFirst({
      where: {
        isActive: true,
        OR: [
          { staffType: ShiftStaffType.BOTH },
          {
            staffType:
              staffType === StaffType.ACADEMIC
                ? ShiftStaffType.ACADEMIC
                : ShiftStaffType.NON_ACADEMIC,
          },
        ],
      },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    return fallback?.id ?? null;
  }

  async assertAssignableShift(
    shiftId: string,
    staffType: StaffType,
    options?: { requireActive?: boolean },
  ) {
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      select: { id: true, name: true, staffType: true, isActive: true },
    });
    if (!shift) throw new BadRequestException('Shift not found');
    if (options?.requireActive !== false && !shift.isActive) {
      throw new BadRequestException(
        `Shift "${shift.name}" is disabled and cannot be assigned`,
      );
    }
    if (!shiftCompatibleWithStaffType(shift.staffType, staffType)) {
      throw new BadRequestException(
        `Shift "${shift.name}" is not available for ${staffType === StaffType.ACADEMIC ? 'Academic' : 'Non-Academic'} staff`,
      );
    }
    return shift;
  }

  private assertHr(actorRole?: Role) {
    if (actorRole !== Role.HR) {
      throw new ForbiddenException('Only HR can manage working shifts');
    }
  }

  private assertTimes(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('endTime must be after startTime');
    }
  }

  private rethrowUnique(error: unknown, name: string): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(`A shift named "${name.trim()}" already exists`);
    }
  }
}
