import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { colomboDayBounds } from '../bookings/booking-rules';
import { assertUpload } from '../files/file-policy';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import type { CreateNewsDto } from './dto/create-news.dto';
import type { FindNewsQueryDto } from './dto/find-news-query.dto';
import type { UpdateNewsDto } from './dto/update-news.dto';

const PUBLISHER_EMAILS: Partial<Record<Role, readonly string[]>> = {
  [Role.HR]: ['hr@scot.lk'],
  [Role.DI]: ['it@scot.lk', 'di@scot.lk'],
  [Role.ADMIN_LOGISTICS]: ['admin@scot.lk'],
};

const DEPARTMENT_LABEL: Partial<Record<Role, string>> = {
  [Role.HR]: 'HR Department',
  [Role.DI]: 'Digital Infrastructure',
  [Role.ADMIN_LOGISTICS]: 'Admin Department',
  [Role.HOD]: 'Marketing Department',
};

const newsSelect = {
  id: true,
  title: true,
  description: true,
  imageUrl: true,
  imageFileName: true,
  externalUrl: true,
  publishedAt: true,
  endsAt: true,
  publisherRole: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CampusNewsSelect;

@Injectable()
export class NewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async findAll(query: FindNewsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 6;
    const where: Prisma.CampusNewsWhereInput = { deletedAt: null };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.campusNews.count({ where }),
      this.prisma.campusNews.findMany({
        where,
        select: newsSelect,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const pageCount = Math.max(1, Math.ceil(total / limit));
    return {
      items: rows.map((row) => this.serialize(row)),
      page,
      limit,
      total,
      pageCount,
      totalPages: pageCount,
    };
  }

  async create(dto: CreateNewsDto) {
    const publisher = await this.assertPublisher(
      dto.actorUserId,
      dto.actorRole,
    );
    this.assertDateRange(dto.publishedAt, dto.endsAt);
    await this.assertImage(dto.imageFileName, dto.imageUrl);
    const row = await this.prisma.campusNews.create({
      data: {
        title: dto.title.trim(),
        description: dto.description.trim(),
        imageUrl: dto.imageUrl,
        imageFileName: dto.imageFileName.trim(),
        externalUrl: dto.externalUrl?.trim() || null,
        publishedAt: this.dateOnly(dto.publishedAt),
        endsAt: dto.endsAt ? this.dateOnly(dto.endsAt) : null,
        publisherRole: publisher.role,
        createdById: publisher.id,
      },
      select: newsSelect,
    });
    return this.serialize(row);
  }

  async update(id: string, dto: UpdateNewsDto) {
    if (!dto.actorUserId || !dto.actorRole) {
      throw new BadRequestException('actorUserId and actorRole are required');
    }
    const publisher = await this.assertPublisher(
      dto.actorUserId,
      dto.actorRole,
    );
    const existing = await this.requireNews(id);
    if (
      existing.createdById !== publisher.id &&
      existing.publisherRole !== publisher.role
    ) {
      throw new ForbiddenException(
        'You can only edit news published by your own role',
      );
    }
    const publishedAt = dto.publishedAt ?? this.dateKey(existing.publishedAt);
    const endsAt =
      dto.endsAt === undefined
        ? existing.endsAt
          ? this.dateKey(existing.endsAt)
          : null
        : dto.endsAt;
    this.assertDateRange(publishedAt, endsAt);
    if (dto.imageUrl || dto.imageFileName) {
      await this.assertImage(
        dto.imageFileName ?? existing.imageFileName,
        dto.imageUrl ?? existing.imageUrl,
      );
    }
    const row = await this.prisma.campusNews.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.imageFileName !== undefined
          ? { imageFileName: dto.imageFileName.trim() }
          : {}),
        ...(dto.externalUrl !== undefined
          ? { externalUrl: dto.externalUrl.trim() || null }
          : {}),
        ...(dto.publishedAt !== undefined
          ? { publishedAt: this.dateOnly(dto.publishedAt) }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? this.dateOnly(dto.endsAt) : null }
          : {}),
      },
      select: newsSelect,
    });
    return this.serialize(row);
  }

  async remove(id: string, actorRole: Role, actorUserId: string) {
    const publisher = await this.assertPublisher(actorUserId, actorRole);
    const existing = await this.requireNews(id);
    if (
      existing.createdById !== publisher.id &&
      existing.publisherRole !== publisher.role
    ) {
      throw new ForbiddenException(
        'You can only delete news published by your own role',
      );
    }
    await this.prisma.campusNews.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { id, deleted: true };
  }

  private async assertPublisher(actorUserId: string, actorRole: Role) {
    if (actorRole === Role.HOD) {
      const user = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: {
          id: true,
          role: true,
          email: true,
          status: true,
          isSystemAdmin: true,
          department: { select: { name: true, code: true } },
        },
      });
      const isMarketingDept =
        Boolean(
          user?.department?.name?.trim().toLowerCase().includes('marketing'),
        ) || user?.department?.code?.trim().toUpperCase() === 'MKT';
      const isInactive =
        !user ||
        user.status === 'RESIGNED' ||
        user.status === 'TERMINATED' ||
        user.status === 'DISMISSED';
      if (!user || user.role !== Role.HOD || isInactive || !isMarketingDept) {
        throw new ForbiddenException(
          'Only HR, Digital Infrastructure, Admin, and Marketing HOD can publish news',
        );
      }
      return user;
    }

    const allowed = PUBLISHER_EMAILS[actorRole];
    if (!allowed) {
      throw new ForbiddenException(
        'Only HR, Digital Infrastructure, Admin, and Marketing HOD can publish news',
      );
    }
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true, email: true, isSystemAdmin: true },
    });
    if (
      !user ||
      user.role !== actorRole ||
      !user.isSystemAdmin ||
      !allowed.includes(user.email.toLowerCase())
    ) {
      throw new ForbiddenException(
        'Only HR, Digital Infrastructure, Admin, and Marketing HOD can publish news',
      );
    }
    return user;
  }

  private async requireNews(id: string) {
    const row = await this.prisma.campusNews.findFirst({
      where: { id, deletedAt: null },
      select: newsSelect,
    });
    if (!row) throw new NotFoundException('News item not found');
    return row;
  }

  private async assertImage(fileName?: string | null, dataUrl?: string | null) {
    if (!dataUrl) throw new BadRequestException('Add a news image or banner');
    const limits = await this.settings.getUploadLimits();
    await assertUpload({
      kind: 'photo',
      fileName,
      dataUrl,
      maxSizeMB: limits.maxPhotoSizeMB,
    });
  }

  private assertPublishedAt(date: string) {
    colomboDayBounds(date);
  }

  private assertDateRange(publishedAt: string, endsAt?: string | null) {
    this.assertPublishedAt(publishedAt);
    if (!endsAt) return;
    this.assertPublishedAt(endsAt);
    if (endsAt < publishedAt) {
      throw new BadRequestException(
        'End date must be on or after the publication date',
      );
    }
  }

  private dateOnly(date: string) {
    return new Date(`${date}T00:00:00.000Z`);
  }

  private dateKey(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private serialize(
    row: Prisma.CampusNewsGetPayload<{ select: typeof newsSelect }>,
  ) {
    const created = row.createdAt.getTime();
    const updated = row.updatedAt.getTime();
    const edited = updated > created;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      imageUrl: row.imageUrl,
      imageFileName: row.imageFileName,
      externalUrl: row.externalUrl,
      publishedAt: this.dateKey(row.publishedAt),
      endsAt: row.endsAt ? this.dateKey(row.endsAt) : null,
      publisherRole: row.publisherRole,
      department: DEPARTMENT_LABEL[row.publisherRole] ?? 'SCOT Campus',
      createdById: row.createdById,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      edited,
    };
  }
}
