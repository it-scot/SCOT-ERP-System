import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { assertUpload } from '../files/file-policy';
import { DEFAULT_LEAVE_POLICY } from '../hr/leave-policy.default';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const ADMIN_ROLES = new Set<Role>([Role.HR, Role.ADMIN_LOGISTICS, Role.DI]);

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const settings = await this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        maxPhotoSizeMB: 2,
        maxDocumentSizeMB: 5,
        leavePolicyText: DEFAULT_LEAVE_POLICY,
      },
    });

    if (!settings.leavePolicyText.trim()) {
      return this.prisma.systemSettings.update({
        where: { id: 'default' },
        data: { leavePolicyText: DEFAULT_LEAVE_POLICY },
      });
    }

    return settings;
  }

  async update(dto: UpdateSettingsDto) {
    if (!ADMIN_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only HR, Admin & Logistics, and DI can change system settings',
      );
    }

    const current = await this.get();

    if (dto.campusLogoUrl !== undefined && dto.campusLogoUrl) {
      assertUpload({
        kind: 'photo',
        dataUrl: dto.campusLogoUrl,
        maxSizeMB: current.maxPhotoSizeMB,
      });
    }

    return this.prisma.systemSettings.update({
      where: { id: 'default' },
      data: {
        ...(dto.maxPhotoSizeMB !== undefined
          ? { maxPhotoSizeMB: dto.maxPhotoSizeMB }
          : {}),
        ...(dto.maxDocumentSizeMB !== undefined
          ? { maxDocumentSizeMB: dto.maxDocumentSizeMB }
          : {}),
        ...(dto.leavePolicyText !== undefined
          ? { leavePolicyText: dto.leavePolicyText }
          : {}),
        ...(dto.campusLogoUrl !== undefined
          ? {
              campusLogoUrl: dto.campusLogoUrl?.trim()
                ? dto.campusLogoUrl.trim()
                : null,
            }
          : {}),
      },
    });
  }
}
