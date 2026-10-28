import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const ADMIN_ROLES = new Set<Role>([Role.HR, Role.ADMIN_LOGISTICS, Role.DI]);

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    return this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        maxPhotoSizeMB: 2,
        maxDocumentSizeMB: 5,
      },
    });
  }

  async update(dto: UpdateSettingsDto) {
    if (!ADMIN_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only HR, Admin & Logistics, and DI can change upload settings',
      );
    }

    await this.get();
    return this.prisma.systemSettings.update({
      where: { id: 'default' },
      data: {
        maxPhotoSizeMB: dto.maxPhotoSizeMB,
        maxDocumentSizeMB: dto.maxDocumentSizeMB,
      },
    });
  }
}
