import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDesignationDto } from './dto/create-designation.dto';

@Controller('designations')
@UseGuards(InternalWriteGuard)
export class DesignationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  findAll() {
    return this.prisma.designation.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        isCustom: true,
        isActive: true,
      },
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateDesignationDto) {
    if (dto.actorRole !== Role.HR && dto.actorRole !== Role.DI) {
      throw new BadRequestException('Only HR or DI can add designations');
    }

    const name = dto.name.trim().replace(/\s+/g, ' ');
    if (!name) {
      throw new BadRequestException('Designation name is required');
    }

    const existing = await this.prisma.designation.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true, name: true, isActive: true },
    });

    if (existing) {
      if (!existing.isActive) {
        return this.prisma.designation.update({
          where: { id: existing.id },
          data: { isActive: true },
          select: { id: true, name: true, isCustom: true, isActive: true },
        });
      }
      throw new ConflictException(
        `Designation already exists: ${existing.name}`,
      );
    }

    return this.prisma.designation.create({
      data: { name, isCustom: true, isActive: true },
      select: { id: true, name: true, isCustom: true, isActive: true },
    });
  }
}
