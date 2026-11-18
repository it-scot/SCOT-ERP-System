import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';

const ROOM_MANAGERS = new Set<Role>([Role.ADMIN_LOGISTICS, Role.DI]);

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertManager(role: Role) {
    if (!ROOM_MANAGERS.has(role)) {
      throw new ForbiddenException(
        'Only Admin & Logistics or DI can manage rooms.',
      );
    }
  }

  async findAll(includeInactive = false) {
    return this.prisma.classroomRoom.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ building: 'asc' }, { name: 'asc' }],
    });
  }

  async findOne(id: string) {
    const room = await this.prisma.classroomRoom.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Room not found.');
    return room;
  }

  async create(dto: CreateRoomDto) {
    this.assertManager(dto.actorRole);
    const building = dto.building.trim();
    const name = dto.name.trim();
    if (!building || !name) {
      throw new BadRequestException('Building and room name are required.');
    }

    const existing = await this.prisma.classroomRoom.findFirst({
      where: {
        building: { equals: building, mode: 'insensitive' },
        name: { equals: name, mode: 'insensitive' },
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Room "${name}" already exists in ${building}.`,
      );
    }

    return this.prisma.classroomRoom.create({
      data: {
        building,
        name,
        capacity: dto.capacity,
        facilities: dto.facilities ?? [],
        createdById: dto.actorUserId,
      },
    });
  }

  async update(id: string, dto: UpdateRoomDto) {
    this.assertManager(dto.actorRole);
    await this.findOne(id);

    const building = dto.building?.trim();
    const name = dto.name?.trim();

    if (building || name) {
      const current = await this.findOne(id);
      const nextBuilding = building ?? current.building;
      const nextName = name ?? current.name;
      const clash = await this.prisma.classroomRoom.findFirst({
        where: {
          id: { not: id },
          building: { equals: nextBuilding, mode: 'insensitive' },
          name: { equals: nextName, mode: 'insensitive' },
        },
      });
      if (clash) {
        throw new BadRequestException(
          `Room "${nextName}" already exists in ${nextBuilding}.`,
        );
      }
    }

    return this.prisma.classroomRoom.update({
      where: { id },
      data: {
        ...(building !== undefined ? { building } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.facilities !== undefined ? { facilities: dto.facilities } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async remove(id: string, actorUserId: string, actorRole: Role) {
    this.assertManager(actorRole);
    await this.findOne(id);

    const futureBookings = await this.prisma.classroomBookingRoom.count({
      where: {
        roomId: id,
        booking: {
          status: 'CONFIRMED',
          date: { gte: new Date() },
        },
      },
    });
    if (futureBookings > 0) {
      throw new BadRequestException(
        'Cannot delete a room with upcoming confirmed bookings. Deactivate it instead.',
      );
    }

    // Soft-delete preferred when historical links exist
    const anyLinks = await this.prisma.classroomBookingRoom.count({
      where: { roomId: id },
    });
    if (anyLinks > 0) {
      return this.prisma.classroomRoom.update({
        where: { id },
        data: { isActive: false },
      });
    }

    await this.prisma.classroomRoom.delete({ where: { id } });
    return { id, deleted: true, actorUserId };
  }
}
