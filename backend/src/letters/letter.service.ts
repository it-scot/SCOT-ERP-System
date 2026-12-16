import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { assertUpload } from '../files/file-policy';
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

@Injectable()
export class LetterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async findByUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    return this.prisma.letter.findMany({
      where: { userId, deletedAt: null },
      select: letterSelect,
      orderBy: { issuedAt: 'desc' },
    });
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

    const limits = await this.settings.get();
    await assertUpload({
      kind: 'document',
      fileName: dto.fileName,
      dataUrl: dto.fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    return this.prisma.letter.create({
      data: {
        type: dto.type,
        title: dto.title.trim(),
        issuedAt: new Date(dto.issuedAt),
        fileUrl: dto.fileUrl?.trim() || `mock://letters/${dto.fileName.trim()}`,
        fileName: dto.fileName.trim(),
        notes: dto.notes?.trim(),
        user: { connect: { id: dto.userId } },
        uploadedBy: { connect: { id: dto.uploadedById } },
      },
      select: letterSelect,
    });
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

    return this.prisma.letter.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: letterSelect,
    });
  }
}
