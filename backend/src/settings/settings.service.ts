import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { assertUpload, parseDataUrl } from '../files/file-policy';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const SETTINGS_ROLES = new Set<Role>([Role.HR, Role.DI]);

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
    if (!SETTINGS_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only HR and DI can change system settings',
      );
    }

    const current = await this.get();

    if (
      dto.maxPhotoSizeMB !== undefined ||
      dto.maxDocumentSizeMB !== undefined
    ) {
      if (dto.actorRole !== Role.DI) {
        throw new ForbiddenException(
          'Only DI can change upload size limits',
        );
      }
    }

    if (dto.campusLogoUrl !== undefined) {
      if (dto.actorRole !== Role.DI) {
        throw new ForbiddenException(
          'Only DI can upload or change the campus logo',
        );
      }
      if (dto.campusLogoUrl) {
        assertUpload({
          kind: 'photo',
          dataUrl: dto.campusLogoUrl,
          maxSizeMB: current.maxPhotoSizeMB,
        });
      }
    }

    if (
      dto.leavePolicyPdfUrl !== undefined ||
      dto.leavePolicyFileName !== undefined
    ) {
      if (dto.actorRole !== Role.DI && dto.actorRole !== Role.HR) {
        throw new ForbiddenException(
          'Only DI and HR can manage the leave policy PDF',
        );
      }
    }

    if (dto.leavePolicyPdfUrl !== undefined && dto.leavePolicyPdfUrl) {
      assertLeavePolicyPdf({
        dataUrl: dto.leavePolicyPdfUrl,
        fileName: dto.leavePolicyFileName,
        maxSizeMB: current.maxDocumentSizeMB,
      });
    }

    const clearingPolicy =
      dto.leavePolicyPdfUrl !== undefined &&
      (!dto.leavePolicyPdfUrl || !dto.leavePolicyPdfUrl.trim());

    return this.prisma.systemSettings.update({
      where: { id: 'default' },
      data: {
        ...(dto.maxPhotoSizeMB !== undefined
          ? { maxPhotoSizeMB: dto.maxPhotoSizeMB }
          : {}),
        ...(dto.maxDocumentSizeMB !== undefined
          ? { maxDocumentSizeMB: dto.maxDocumentSizeMB }
          : {}),
        ...(dto.leavePolicyPdfUrl !== undefined
          ? {
              leavePolicyPdfUrl: clearingPolicy
                ? null
                : dto.leavePolicyPdfUrl!.trim(),
              leavePolicyFileName: clearingPolicy
                ? null
                : (dto.leavePolicyFileName?.trim() || 'leave-policy.pdf'),
            }
          : {}),
        ...(dto.leavePolicyFileName !== undefined &&
        dto.leavePolicyPdfUrl === undefined
          ? {
              leavePolicyFileName: dto.leavePolicyFileName?.trim() || null,
            }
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

function assertLeavePolicyPdf(options: {
  dataUrl: string;
  fileName?: string | null;
  maxSizeMB: number;
}) {
  const name = options.fileName?.trim() ?? '';
  if (name && !name.toLowerCase().endsWith('.pdf')) {
    throw new BadRequestException('Leave policy must be a PDF file');
  }

  assertUpload({
    kind: 'document',
    fileName: name || 'leave-policy.pdf',
    dataUrl: options.dataUrl,
    maxSizeMB: options.maxSizeMB,
  });

  const parsed = parseDataUrl(options.dataUrl);
  if (parsed?.mime && parsed.mime !== 'application/pdf') {
    throw new BadRequestException('Leave policy must be a PDF file');
  }
}
