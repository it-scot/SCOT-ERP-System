import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NotificationType, Prisma, Role } from '@prisma/client';
import type { VerifiedActor } from '../common/guards/internal-access.guard';
import { assertUpload } from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateLetterDto } from './dto/create-letter.dto';

const LETTER_UPLOAD_ROLES = new Set<Role>([
  Role.HR,
  Role.ADMIN_LOGISTICS,
  Role.DI,
]);

const letterSelect = {
  id: true,
  type: true,
  title: true,
  issuedAt: true,
  fileUrl: true,
  fileName: true,
  notes: true,
  userId: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
  uploadedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.LetterSelect;

/** Metadata-only select for list views so multi-MB PDFs are downloaded on demand. */
const letterListSelect = {
  ...letterSelect,
  fileUrl: false,
} satisfies Prisma.LetterSelect;

@Injectable()
export class LetterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private assertCanRead(targetUserId: string, actor?: VerifiedActor) {
    if (!actor) return;
    if (actor.id === targetUserId) return;
    if (LETTER_UPLOAD_ROLES.has(actor.role)) return;
    throw new ForbiddenException(
      'You are not authorized to access these official letters',
    );
  }

  async findByUser(userId: string, actor?: VerifiedActor) {
    this.assertCanRead(userId, actor);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const rows = await this.prisma.letter.findMany({
      where: { userId, deletedAt: null },
      select: letterListSelect,
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
    return rows.map((row) => ({ ...row, fileUrl: null }));
  }

  async findFile(id: string, actor?: VerifiedActor) {
    const row = await this.prisma.letter.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, fileName: true, fileUrl: true },
    });
    if (!row) {
      throw new NotFoundException(`Letter ${id} not found`);
    }
    this.assertCanRead(row.userId, actor);
    return { id: row.id, fileName: row.fileName, fileUrl: row.fileUrl };
  }

  async create(dto: CreateLetterDto) {
    if (!LETTER_UPLOAD_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only HR, Admin & Logistics, and DI can upload letters',
      );
    }

    const [owner, uploader] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: { id: true },
      }),
      this.prisma.user.findUnique({
        where: { id: dto.uploadedById },
        select: { id: true },
      }),
    ]);

    if (!owner) {
      throw new BadRequestException('Staff member not found');
    }
    if (!uploader) {
      throw new BadRequestException('Uploader not found');
    }

    const limits = await this.settings.getUploadLimits();
    await assertUpload({
      kind: 'document',
      fileName: dto.fileName,
      dataUrl: dto.fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    const trimmedUrl = dto.fileUrl?.trim();
    if (!trimmedUrl) {
      throw new BadRequestException('A valid document file is required');
    }

    const created = await this.prisma.letter.create({
      data: {
        type: dto.type,
        title: dto.title.trim(),
        issuedAt: new Date(dto.issuedAt),
        fileUrl: trimmedUrl,
        fileName: dto.fileName.trim(),
        notes: dto.notes?.trim(),
        user: { connect: { id: dto.userId } },
        uploadedBy: { connect: { id: dto.uploadedById } },
      },
      select: letterSelect,
    });

    if (this.notifications && dto.userId !== dto.uploadedById) {
      await this.notifications.safeCreate(
        {
          userId: dto.userId,
          type: NotificationType.LETTER_UPLOADED,
          title: 'New official letter uploaded',
          message: `HR uploaded "${created.title}" to your profile letters.`,
        },
        { skipEntityCheck: true, context: 'letters.create' },
      );
    }

    return created;
  }

  async remove(id: string, actorRole: Role) {
    if (!LETTER_UPLOAD_ROLES.has(actorRole)) {
      throw new ForbiddenException(
        'Only HR, Admin & Logistics, and DI can delete letters',
      );
    }

    const letter = await this.prisma.letter.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!letter) {
      throw new NotFoundException(`Letter ${id} not found`);
    }

    const deleted = await this.prisma.letter.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: letterListSelect,
    });
    return { ...deleted, fileUrl: null };
  }
}
