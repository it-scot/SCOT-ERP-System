import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetDocumentStatus,
  AssetDocumentType,
  AssetStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfirmAssetDocumentDto } from './dto/confirm-asset-document.dto';
import { CreateAssetDocumentDto } from './dto/create-asset-document.dto';

const PREFIX: Record<AssetDocumentType, string> = {
  HANDOVER: 'AH',
  RETURN: 'AR',
  CLEARANCE: 'AC',
};

const documentSelect = {
  id: true,
  documentNo: true,
  type: true,
  status: true,
  category: true,
  employeeId: true,
  issuedById: true,
  assetIds: true,
  assignmentIds: true,
  notes: true,
  confirmedAt: true,
  createdAt: true,
  updatedAt: true,
  employee: {
    select: {
      id: true,
      fullName: true,
      employeeId: true,
      email: true,
      department: { select: { id: true, name: true, code: true } },
    },
  },
  issuedBy: {
    select: {
      id: true,
      fullName: true,
      employeeId: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.AssetDocumentSelect;

@Injectable()
export class AssetDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async createDraft(dto: CreateAssetDocumentDto) {
    this.assertManager(dto.actorRole, dto.category);
    await this.requireUser(dto.actorUserId);
    const employee = await this.requireEmployee(dto.employeeUserId);

    const assetIds = [...new Set(dto.assetIds.map((id) => id.trim()).filter(Boolean))];
    if (!assetIds.length) {
      throw new BadRequestException('Select at least one asset');
    }

    const assets = await this.prisma.asset.findMany({
      where: { id: { in: assetIds } },
      select: {
        id: true,
        assetCode: true,
        name: true,
        serialNumber: true,
        condition: true,
        category: true,
        status: true,
      },
    });
    if (assets.length !== assetIds.length) {
      throw new BadRequestException('One or more selected assets were not found');
    }
    for (const asset of assets) {
      if (asset.category !== dto.category) {
        throw new BadRequestException(
          `Asset ${asset.assetCode} is not in the ${dto.category === AssetCategory.IT ? 'IT' : 'Non-IT'} scope`,
        );
      }
    }

    let assignmentIds: string[] | null = null;

    if (dto.type === AssetDocumentType.HANDOVER) {
      for (const asset of assets) {
        if (asset.status !== AssetStatus.AVAILABLE) {
          throw new BadRequestException(
            `${asset.assetCode} is not available for handover`,
          );
        }
      }
    } else {
      const requested =
        dto.assignmentIds?.map((id) => id.trim()).filter(Boolean) ?? [];
      if (!requested.length) {
        throw new BadRequestException('Select at least one active assignment');
      }
      const assignments = await this.prisma.assetAssignment.findMany({
        where: {
          id: { in: requested },
          returnedAt: null,
          userId: employee.id,
          assetId: { in: assetIds },
        },
        select: {
          id: true,
          assetId: true,
          asset: { select: { category: true, assetCode: true } },
        },
      });
      if (assignments.length !== requested.length) {
        throw new BadRequestException(
          'One or more selected assignments are invalid or already returned',
        );
      }
      for (const row of assignments) {
        if (row.asset.category !== dto.category) {
          throw new BadRequestException(
            `${row.asset.assetCode} is outside this document scope`,
          );
        }
      }
      assignmentIds = assignments.map((row) => row.id);
    }

    const documentNo = await this.nextDocumentNo(dto.type);
    const document = await this.prisma.assetDocument.create({
      data: {
        documentNo,
        type: dto.type,
        status: AssetDocumentStatus.DRAFT,
        category: dto.category,
        employeeId: employee.id,
        issuedById: dto.actorUserId,
        assetIds,
        assignmentIds: assignmentIds ?? undefined,
        notes: dto.notes?.trim() || null,
      },
      select: documentSelect,
    });

    if (dto.type === AssetDocumentType.HANDOVER) {
      await this.notifyHr({
        type: NotificationType.ASSET_HANDOVER,
        title: 'Asset handover document',
        message: `${document.issuedBy.fullName} prepared handover ${document.documentNo} for ${employee.fullName} (${assets.length} asset${assets.length === 1 ? '' : 's'}: ${assets
          .slice(0, 3)
          .map((a) => a.assetCode)
          .join(', ')}${assets.length > 3 ? '…' : ''}).`,
        assetDocumentId: document.id,
        excludeUserId: dto.actorUserId,
      });
    }

    return {
      ...document,
      assets,
    };
  }

  async confirm(id: string, dto: ConfirmAssetDocumentDto) {
    const document = await this.prisma.assetDocument.findUnique({
      where: { id },
      select: {
        ...documentSelect,
      },
    });
    if (!document) {
      throw new NotFoundException('Asset document not found');
    }
    this.assertManager(dto.actorRole, document.category);
    await this.requireUser(dto.actorUserId);

    if (document.status === AssetDocumentStatus.CONFIRMED) {
      throw new BadRequestException('This document is already confirmed');
    }

    const assetIds = asStringArray(document.assetIds);
    const assignmentIds = asStringArray(document.assignmentIds);

    if (document.type === AssetDocumentType.HANDOVER) {
      for (const assetId of assetIds) {
        await this.assignToEmployee({
          assetId,
          userId: document.employeeId,
          actorUserId: dto.actorUserId,
          actorRole: dto.actorRole,
          notes: document.notes,
        });
      }
    } else {
      if (!assignmentIds.length) {
        throw new BadRequestException('No assignments linked to this document');
      }
      for (const assignmentId of assignmentIds) {
        await this.returnOne({
          assignmentId,
          actorUserId: dto.actorUserId,
          actorRole: dto.actorRole,
          notes: document.notes,
        });
      }
    }

    const confirmed = await this.prisma.assetDocument.update({
      where: { id },
      data: {
        status: AssetDocumentStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
      select: documentSelect,
    });

    if (document.type === AssetDocumentType.CLEARANCE) {
      const codes = (
        await this.prisma.asset.findMany({
          where: { id: { in: assetIds } },
          select: { assetCode: true },
          take: 5,
        })
      ).map((row) => row.assetCode);
      await this.notifyHr({
        type: NotificationType.ASSET_CLEARANCE,
        title: 'Asset clearance completed',
        message: `${confirmed.issuedBy.fullName} cleared ${assetIds.length} asset${assetIds.length === 1 ? '' : 's'} for ${confirmed.employee.fullName} (${confirmed.documentNo}${codes.length ? `: ${codes.join(', ')}` : ''}${assetIds.length > codes.length ? '…' : ''}).`,
        assetDocumentId: confirmed.id,
        excludeUserId: dto.actorUserId,
      });
    } else if (document.type === AssetDocumentType.RETURN) {
      await this.notifyHr({
        type: NotificationType.ASSET_RETURN,
        title: 'Asset return recorded',
        message: `${confirmed.issuedBy.fullName} recorded return ${confirmed.documentNo} for ${confirmed.employee.fullName} (${assetIds.length} asset${assetIds.length === 1 ? '' : 's'}).`,
        assetDocumentId: confirmed.id,
        excludeUserId: dto.actorUserId,
      });
    }

    return confirmed;
  }

  async findOne(id: string) {
    const document = await this.prisma.assetDocument.findUnique({
      where: { id },
      select: documentSelect,
    });
    if (!document) {
      throw new NotFoundException('Asset document not found');
    }
    const assets = await this.prisma.asset.findMany({
      where: { id: { in: asStringArray(document.assetIds) } },
      select: {
        id: true,
        assetCode: true,
        name: true,
        serialNumber: true,
        condition: true,
        category: true,
        status: true,
        type: true,
      },
    });
    return { ...document, assets };
  }

  private async nextDocumentNo(type: AssetDocumentType) {
    const year = new Date().getFullYear();
    const prefix = `${PREFIX[type]}-${year}-`;
    const latest = await this.prisma.assetDocument.findFirst({
      where: { documentNo: { startsWith: prefix } },
      orderBy: { documentNo: 'desc' },
      select: { documentNo: true },
    });
    let seq = 1;
    if (latest?.documentNo) {
      const raw = latest.documentNo.slice(prefix.length);
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed)) seq = parsed + 1;
    }
    return `${prefix}${String(seq).padStart(3, '0')}`;
  }

  private async assignToEmployee(input: {
    assetId: string;
    userId: string;
    actorUserId: string;
    actorRole: Role;
    notes?: string | null;
  }) {
    const asset = await this.prisma.asset.findUnique({
      where: { id: input.assetId },
      select: { id: true, assetCode: true, category: true, status: true },
    });
    if (!asset) {
      throw new BadRequestException('Asset not found');
    }
    this.assertManager(input.actorRole, asset.category);
    if (asset.status !== AssetStatus.AVAILABLE) {
      throw new BadRequestException(
        `${asset.assetCode} is no longer available — refresh and try again`,
      );
    }
    const active = await this.prisma.assetAssignment.findFirst({
      where: { assetId: asset.id, returnedAt: null },
      select: { id: true },
    });
    if (active) {
      throw new BadRequestException(
        `${asset.assetCode} already has an active assignment`,
      );
    }
    const employee = await this.requireEmployee(input.userId);
    await this.prisma.$transaction([
      this.prisma.assetAssignment.create({
        data: {
          assetId: asset.id,
          userId: employee.id,
          assignedById: input.actorUserId,
          notes: input.notes?.trim() || null,
        },
      }),
      this.prisma.asset.update({
        where: { id: asset.id },
        data: {
          status: AssetStatus.ASSIGNED,
          currentDepartmentId: employee.departmentId,
        },
      }),
    ]);
  }

  private async returnOne(input: {
    assignmentId: string;
    actorUserId: string;
    actorRole: Role;
    notes?: string | null;
  }) {
    const assignment = await this.prisma.assetAssignment.findUnique({
      where: { id: input.assignmentId },
      include: {
        asset: {
          select: { id: true, assetCode: true, category: true, status: true },
        },
      },
    });
    if (!assignment) {
      throw new BadRequestException('Assignment not found');
    }
    if (assignment.returnedAt) {
      return;
    }
    this.assertManager(input.actorRole, assignment.asset.category);
    const stockDepartmentId = await this.stockDepartmentId(
      assignment.asset.category,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.assetAssignment.update({
        where: { id: assignment.id },
        data: {
          returnedAt: new Date(),
          notes: input.notes?.trim() || assignment.notes,
        },
      });
      const stillActive = await tx.assetAssignment.findFirst({
        where: { assetId: assignment.assetId, returnedAt: null },
        select: {
          departmentId: true,
          user: { select: { departmentId: true } },
        },
      });
      if (!stillActive) {
        await tx.asset.update({
          where: { id: assignment.assetId },
          data: {
            ...(assignment.asset.status !== AssetStatus.UNDER_REPAIR
              ? { status: AssetStatus.AVAILABLE }
              : {}),
            currentDepartmentId: stockDepartmentId,
          },
        });
      } else {
        await tx.asset.update({
          where: { id: assignment.assetId },
          data: {
            currentDepartmentId:
              stillActive.departmentId ??
              stillActive.user?.departmentId ??
              stockDepartmentId,
          },
        });
      }
    });
  }

  private async notifyHr(input: {
    type: NotificationType;
    title: string;
    message: string;
    assetDocumentId: string;
    excludeUserId?: string;
  }) {
    const hrs = await this.prisma.user.findMany({
      where: {
        role: Role.HR,
        status: { notIn: ['RESIGNED', 'TERMINATED'] },
      },
      select: { id: true },
    });
    for (const hr of hrs) {
      if (input.excludeUserId && hr.id === input.excludeUserId) continue;
      await this.notifications.create({
        userId: hr.id,
        type: input.type,
        title: input.title,
        message: input.message,
        assetDocumentId: input.assetDocumentId,
      });
    }
  }

  private assertManager(role: Role, category: AssetCategory) {
    const ok =
      (category === AssetCategory.IT && role === Role.DI) ||
      (category === AssetCategory.NON_IT && role === Role.ADMIN_LOGISTICS);
    if (!ok) {
      throw new ForbiddenException(
        category === AssetCategory.IT
          ? 'Only Digital Infrastructure can manage IT asset documents'
          : 'Only Admin & Logistics can manage Non-IT asset documents',
      );
    }
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireEmployee(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        email: true,
        departmentId: true,
        department: { select: { id: true, name: true, code: true } },
      },
    });
    if (!user) {
      throw new BadRequestException('Employee not found');
    }
    if (!user.departmentId) {
      throw new BadRequestException(
        'That employee has no department — set a department on their profile first',
      );
    }
    return user as typeof user & { departmentId: string };
  }

  private async stockDepartmentId(category: AssetCategory) {
    const code = category === AssetCategory.IT ? 'DI' : 'ADM-LOG';
    const department = await this.prisma.department.findFirst({
      where: {
        OR: [
          { code },
          {
            name:
              category === AssetCategory.IT
                ? 'Digital Infrastructure'
                : 'Admin & Logistic',
          },
        ],
      },
      select: { id: true },
    });
    if (!department) {
      throw new BadRequestException(
        `Stock department (${code}) is missing — seed departments first`,
      );
    }
    return department.id;
  }
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}
