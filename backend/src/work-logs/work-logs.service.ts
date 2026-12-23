import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dayEndExclusiveUtc, dayStartUtc } from './date-range';
import { CreateWorkLogDto } from './dto/create-work-log.dto';
import { FindWorkLogsQueryDto } from './dto/find-work-logs-query.dto';
import { UpdateWorkLogDto } from './dto/update-work-log.dto';

const workLogSelect = {
  id: true,
  userId: true,
  date: true,
  workType: true,
  title: true,
  description: true,
  minutesSpent: true,
  ticketId: true,
  createdAt: true,
  updatedAt: true,
  ticket: {
    select: { id: true, ticketNo: true, title: true, status: true },
  },
} satisfies Prisma.WorkLogSelect;

@Injectable()
export class WorkLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateWorkLogDto) {
    this.assertDi(dto.actorRole);
    await this.requireActor(dto.actorUserId);
    const minutesSpent = this.toMinutes(dto.hours, dto.minutes);
    await this.assertTicket(dto.ticketId);

    return this.prisma.workLog.create({
      data: {
        userId: dto.actorUserId,
        date: dayStartUtc(dto.date),
        workType: dto.workType,
        title: dto.title.trim(),
        description: dto.description.trim(),
        minutesSpent,
        ticketId: dto.ticketId || null,
      },
      select: workLogSelect,
    });
  }

  async findMine(query: FindWorkLogsQueryDto) {
    this.assertDi(query.actorRole);
    await this.requireActor(query.actorUserId);

    return this.prisma.workLog.findMany({
      where: {
        userId: query.actorUserId,
        ...(query.workType ? { workType: query.workType } : {}),
        ...(query.from || query.to
          ? {
              date: {
                ...(query.from ? { gte: dayStartUtc(query.from) } : {}),
                ...(query.to ? { lt: dayEndExclusiveUtc(query.to) } : {}),
              },
            }
          : {}),
      },
      select: workLogSelect,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });
  }

  async update(id: string, dto: UpdateWorkLogDto) {
    if (!dto.actorUserId || !dto.actorRole) {
      throw new BadRequestException('Actor is required');
    }
    this.assertDi(dto.actorRole);
    const log = await this.requireOwnLog(id, dto.actorUserId);

    const hours = dto.hours ?? Math.floor(log.minutesSpent / 60);
    const minutes = dto.minutes ?? log.minutesSpent % 60;
    const minutesSpent =
      dto.hours !== undefined || dto.minutes !== undefined
        ? this.toMinutes(hours, minutes)
        : log.minutesSpent;

    if (dto.ticketId !== undefined) {
      await this.assertTicket(dto.ticketId || undefined);
    }

    return this.prisma.workLog.update({
      where: { id },
      data: {
        ...(dto.date ? { date: dayStartUtc(dto.date) } : {}),
        ...(dto.workType ? { workType: dto.workType } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        minutesSpent,
        ...(dto.ticketId !== undefined
          ? { ticketId: dto.ticketId || null }
          : {}),
      },
      select: workLogSelect,
    });
  }

  async remove(id: string, actorUserId: string, actorRole: Role) {
    this.assertDi(actorRole);
    await this.requireOwnLog(id, actorUserId);
    await this.prisma.workLog.delete({ where: { id } });
    return { ok: true };
  }

  private toMinutes(hours: number, minutes: number) {
    const total = hours * 60 + minutes;
    if (total < 1) {
      throw new BadRequestException('Time spent must be at least 1 minute');
    }
    return total;
  }

  private assertDi(role: Role) {
    if (role !== Role.DI) {
      throw new ForbiddenException('Only DI can manage work logs');
    }
  }

  private async requireActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new BadRequestException('Signed-in staff member not found');
    }
    return user;
  }

  private async requireOwnLog(id: string, actorUserId: string) {
    const log = await this.prisma.workLog.findUnique({
      where: { id },
      select: { id: true, userId: true, minutesSpent: true },
    });
    if (!log) {
      throw new NotFoundException('Work log not found');
    }
    if (log.userId !== actorUserId) {
      throw new ForbiddenException('You can only change your own work logs');
    }
    return log;
  }

  private async assertTicket(ticketId?: string) {
    if (!ticketId) return;
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true },
    });
    if (!ticket) {
      throw new BadRequestException('Related ticket was not found');
    }
  }
}
