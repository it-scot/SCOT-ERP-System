import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { WorkspaceResourceType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateWorkspaceLabelDto,
  RecordResourceAccessDto,
  SetResourceLabelsDto,
  ToggleFavouriteDto,
  UpdateWorkspaceLabelDto,
} from './dto/workspace.dto';
import {
  STARTER_WORKSPACE_LABELS,
  type WorkspaceLabelItem,
} from './workspace.types';

export type ResourceMetaRecord = {
  googleFileId: string;
  resourceType: WorkspaceResourceType;
  isFavourite: boolean;
  lastAccessedAt: Date | null;
  accessCount: number;
  labels: WorkspaceLabelItem[];
};

@Injectable()
export class WorkspaceOrgService {
  constructor(private readonly prisma: PrismaService) {}

  async listLabels(userId: string): Promise<WorkspaceLabelItem[]> {
    const rows = await this.prisma.workspaceLabel.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { resources: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      color: row.color,
      resourceCount: row._count.resources,
    }));
  }

  async seedStarterLabels(userId: string): Promise<WorkspaceLabelItem[]> {
    await this.prisma.workspaceLabel.createMany({
      data: STARTER_WORKSPACE_LABELS.map((item) => ({
        userId,
        name: item.name,
        color: item.color,
      })),
      skipDuplicates: true,
    });
    return this.listLabels(userId);
  }

  async createLabel(
    userId: string,
    dto: CreateWorkspaceLabelDto,
  ): Promise<WorkspaceLabelItem> {
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Label name is required.');
    }
    const existing = await this.prisma.workspaceLabel.findFirst({
      where: {
        userId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Label "${name}" already exists.`);
    }

    const created = await this.prisma.workspaceLabel.create({
      data: {
        userId,
        name,
        color: dto.color ?? '#2563eb',
      },
    });
    return {
      id: created.id,
      name: created.name,
      color: created.color,
      resourceCount: 0,
    };
  }

  async updateLabel(
    userId: string,
    labelId: string,
    dto: UpdateWorkspaceLabelDto,
  ): Promise<WorkspaceLabelItem> {
    const existing = await this.prisma.workspaceLabel.findFirst({
      where: { id: labelId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Label not found.');
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
    if (!nextName) {
      throw new BadRequestException('Label name cannot be empty.');
    }

    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const collision = await this.prisma.workspaceLabel.findFirst({
        where: {
          userId,
          id: { not: labelId },
          name: { equals: nextName, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (collision) {
        throw new ConflictException(`Label "${nextName}" already exists.`);
      }
    }

    const updated = await this.prisma.workspaceLabel.update({
      where: { id: labelId },
      data: {
        name: nextName,
        color: dto.color ?? existing.color,
      },
      include: { _count: { select: { resources: true } } },
    });

    return {
      id: updated.id,
      name: updated.name,
      color: updated.color,
      resourceCount: updated._count.resources,
    };
  }

  async deleteLabel(userId: string, labelId: string): Promise<{ deleted: true }> {
    const deleted = await this.prisma.workspaceLabel.deleteMany({
      where: { id: labelId, userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('Label not found.');
    }
    return { deleted: true };
  }

  async setFavourite(
    userId: string,
    googleFileId: string,
    dto: ToggleFavouriteDto,
  ): Promise<{ googleFileId: string; isFavourite: boolean }> {
    const fileId = googleFileId.trim();
    if (!fileId) {
      throw new BadRequestException('Invalid Google file ID.');
    }

    const updated = await this.prisma.workspaceResourceMeta.upsert({
      where: { userId_googleFileId: { userId, googleFileId: fileId } },
      create: {
        userId,
        googleFileId: fileId,
        resourceType: dto.resourceType,
        cachedTitle: dto.cachedTitle?.trim() || null,
        webViewLink: dto.webViewLink?.trim() || null,
        isFavourite: dto.isFavourite,
      },
      update: {
        isFavourite: dto.isFavourite,
        ...(dto.cachedTitle ? { cachedTitle: dto.cachedTitle.trim() } : {}),
        ...(dto.webViewLink ? { webViewLink: dto.webViewLink.trim() } : {}),
      },
      select: { googleFileId: true, isFavourite: true },
    });

    return updated;
  }

  async setResourceLabels(
    userId: string,
    googleFileId: string,
    dto: SetResourceLabelsDto,
  ): Promise<{ googleFileId: string; labels: WorkspaceLabelItem[] }> {
    const fileId = googleFileId.trim();
    if (!fileId) {
      throw new BadRequestException('Invalid Google file ID.');
    }

    const uniqueIds = Array.from(new Set(dto.labelIds.filter(Boolean)));
    const ownedLabels =
      uniqueIds.length > 0
        ? await this.prisma.workspaceLabel.findMany({
            where: { userId, id: { in: uniqueIds } },
            select: { id: true, name: true, color: true },
          })
        : [];

    if (ownedLabels.length !== uniqueIds.length) {
      throw new BadRequestException(
        'One or more selected labels do not belong to your workspace.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const meta = await tx.workspaceResourceMeta.upsert({
        where: { userId_googleFileId: { userId, googleFileId: fileId } },
        create: {
          userId,
          googleFileId: fileId,
          resourceType: dto.resourceType,
          cachedTitle: dto.cachedTitle?.trim() || null,
          webViewLink: dto.webViewLink?.trim() || null,
        },
        update: {
          ...(dto.cachedTitle ? { cachedTitle: dto.cachedTitle.trim() } : {}),
          ...(dto.webViewLink ? { webViewLink: dto.webViewLink.trim() } : {}),
        },
        select: { id: true },
      });

      await tx.workspaceResourceLabel.deleteMany({
        where: { resourceMetaId: meta.id },
      });

      if (ownedLabels.length > 0) {
        await tx.workspaceResourceLabel.createMany({
          data: ownedLabels.map((label) => ({
            resourceMetaId: meta.id,
            labelId: label.id,
          })),
          skipDuplicates: true,
        });
      }
    });

    ownedLabels.sort((a, b) => a.name.localeCompare(b.name));
    return { googleFileId: fileId, labels: ownedLabels };
  }

  async recordAccess(
    userId: string,
    googleFileId: string,
    dto: RecordResourceAccessDto,
  ): Promise<{ googleFileId: string; lastAccessedAt: string; accessCount: number }> {
    const fileId = googleFileId.trim();
    if (!fileId) {
      throw new BadRequestException('Invalid Google file ID.');
    }

    const now = new Date();
    const updated = await this.prisma.workspaceResourceMeta.upsert({
      where: { userId_googleFileId: { userId, googleFileId: fileId } },
      create: {
        userId,
        googleFileId: fileId,
        resourceType: dto.resourceType,
        cachedTitle: dto.cachedTitle?.trim() || null,
        webViewLink: dto.webViewLink?.trim() || null,
        lastAccessedAt: now,
        accessCount: 1,
      },
      update: {
        lastAccessedAt: now,
        accessCount: { increment: 1 },
        ...(dto.cachedTitle ? { cachedTitle: dto.cachedTitle.trim() } : {}),
        ...(dto.webViewLink ? { webViewLink: dto.webViewLink.trim() } : {}),
      },
      select: { googleFileId: true, lastAccessedAt: true, accessCount: true },
    });

    return {
      googleFileId: updated.googleFileId,
      lastAccessedAt: (updated.lastAccessedAt ?? now).toISOString(),
      accessCount: updated.accessCount,
    };
  }

  async getMetaMap(
    userId: string,
    resourceType?: WorkspaceResourceType,
  ): Promise<Map<string, ResourceMetaRecord>> {
    const rows = await this.prisma.workspaceResourceMeta.findMany({
      where: {
        userId,
        ...(resourceType ? { resourceType } : {}),
      },
      include: {
        labels: {
          include: {
            label: {
              select: { id: true, name: true, color: true },
            },
          },
        },
      },
    });

    const map = new Map<string, ResourceMetaRecord>();
    for (const row of rows) {
      map.set(row.googleFileId, {
        googleFileId: row.googleFileId,
        resourceType: row.resourceType,
        isFavourite: row.isFavourite,
        lastAccessedAt: row.lastAccessedAt,
        accessCount: row.accessCount,
        labels: row.labels
          .map((link) => link.label)
          .sort((a, b) => a.name.localeCompare(b.name)),
      });
    }
    return map;
  }

  async countFavouritesAndLabels(
    userId: string,
  ): Promise<{ favourites: number; labels: number }> {
    const [favourites, labels] = await Promise.all([
      this.prisma.workspaceResourceMeta.count({
        where: { userId, isFavourite: true },
      }),
      this.prisma.workspaceLabel.count({
        where: { userId },
      }),
    ]);
    return { favourites, labels };
  }
}
