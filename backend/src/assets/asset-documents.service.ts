import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetCondition,
  AssetDocumentStatus,
  AssetDocumentType,
  AssetMovementType,
  AssetStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { INACTIVE_EMPLOYMENT_STATUSES } from '../common/exit-cleanup';
import { formatPersonName } from '../common/person-name';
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
  conditions: true,
  linkedTicketId: true,
  linkedTicket: {
    select: {
      id: true,
      ticketNo: true,
      title: true,
      status: true,
    },
  },
  notes: true,
  confirmedAt: true,
  createdAt: true,
  updatedAt: true,
  employee: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      email: true,
      department: { select: { id: true, name: true, code: true } },
    },
  },
  issuedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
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

    const assetIds = [
      ...new Set(dto.assetIds.map((id) => id.trim()).filter(Boolean)),
    ];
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
        _count: { select: { assignments: true } },
      },
    });
    if (assets.length !== assetIds.length) {
      throw new BadRequestException(
        'One or more selected assets were not found',
      );
    }
    for (const asset of assets) {
      if (asset.category !== dto.category) {
        throw new BadRequestException(
          `Asset ${asset.assetCode} is not in the ${dto.category === AssetCategory.IT ? 'IT' : 'Non-IT'} scope`,
        );
      }
    }

    const conditionsMap = buildConditionsMap(dto.conditions, assets, dto.type);

    let assignmentIds: string[] | null = null;

    if (dto.type === AssetDocumentType.HANDOVER) {
      if (INACTIVE_EMPLOYMENT_STATUSES.includes(employee.status)) {
        throw new BadRequestException(
          'Cannot prepare a handover for an exited or inactive staff member',
        );
      }
      const heldAssets = await this.prisma.onboardingAssetHold.findMany({
        where: {
          assetId: { in: assetIds },
          releasedAt: null,
          convertedAt: null,
        },
        select: { asset: { select: { assetCode: true } } },
      });
      if (heldAssets.length > 0) {
        throw new BadRequestException(
          `${heldAssets[0].asset.assetCode} is held for an onboarding employee and cannot be handed over`,
        );
      }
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

    let linkedTicketId: string | null = null;
    if (dto.linkedTicketId?.trim()) {
      const ticket = await this.prisma.ticket.findUnique({
        where: { id: dto.linkedTicketId.trim() },
        select: { id: true },
      });
      if (!ticket) {
        throw new BadRequestException('Linked Helpdesk ticket was not found');
      }
      linkedTicketId = ticket.id;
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
        conditions: conditionsMap,
        linkedTicketId,
        notes: dto.notes?.trim() || null,
      },
      select: documentSelect,
    });

    const assetsWithCondition = assets.map((asset) => ({
      id: asset.id,
      assetCode: asset.assetCode,
      name: asset.name,
      serialNumber: asset.serialNumber,
      condition: conditionsMap[asset.id] ?? asset.condition,
      category: asset.category,
      status: asset.status,
    }));

    if (dto.type === AssetDocumentType.HANDOVER) {
      await this.notifyHr({
        type: NotificationType.ASSET_HANDOVER,
        title: 'Asset handover document',
        message: `${formatPersonName(document.issuedBy)} prepared handover ${document.documentNo} for ${formatPersonName(employee)} (${assets.length} asset${assets.length === 1 ? '' : 's'}: ${assets
          .slice(0, 3)
          .map((a) => a.assetCode)
          .join(', ')}${assets.length > 3 ? '…' : ''}).`,
        assetDocumentId: document.id,
        excludeUserId: dto.actorUserId,
      });
    }

    return {
      ...document,
      assets: assetsWithCondition,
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
    const conditionsMap = asConditionsMap(document.conditions);

    const confirmed = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.assetDocument.updateMany({
        where: { id, status: AssetDocumentStatus.DRAFT },
        data: {
          status: AssetDocumentStatus.CONFIRMED,
          confirmedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This document is already confirmed');
      }

      if (document.type === AssetDocumentType.HANDOVER) {
        await this.assignBatch(tx, {
          assetIds,
          userId: document.employeeId,
          actorUserId: dto.actorUserId,
          actorRole: dto.actorRole,
          notes: document.notes,
          conditionsMap,
          documentId: document.id,
          documentNo: document.documentNo,
          linkedTicketId: document.linkedTicketId ?? null,
          linkedTicketNo: document.linkedTicket?.ticketNo ?? null,
        });
      } else {
        if (!assignmentIds.length) {
          throw new BadRequestException(
            'No assignments linked to this document',
          );
        }
        await this.returnBatch(tx, {
          assignmentIds,
          category: document.category,
          actorUserId: dto.actorUserId,
          actorRole: dto.actorRole,
          notes: document.notes,
          conditionsMap,
          documentId: document.id,
          documentNo: document.documentNo,
          linkedTicketId: document.linkedTicketId ?? null,
          linkedTicketNo: document.linkedTicket?.ticketNo ?? null,
        });
      }

      return tx.assetDocument.findUniqueOrThrow({
        where: { id },
        select: documentSelect,
      });
    });

    if (document.type === AssetDocumentType.HANDOVER) {
      await this.notifyHr({
        type: NotificationType.ASSET_HANDOVER,
        title: 'Asset handover confirmed',
        message: `${formatPersonName(confirmed.issuedBy)} confirmed handover ${confirmed.documentNo} for ${formatPersonName(confirmed.employee)} (${assetIds.length} asset${assetIds.length === 1 ? '' : 's'}).`,
        assetDocumentId: confirmed.id,
        excludeUserId: dto.actorUserId,
      });
      if (confirmed.employeeId && confirmed.employeeId !== dto.actorUserId) {
        await this.notifications.safeCreate(
          {
            userId: confirmed.employeeId,
            type: NotificationType.ASSET_HANDOVER,
            title: 'Assets handed over to you',
            message: `${formatPersonName(confirmed.issuedBy)} confirmed ${assetIds.length} asset${assetIds.length === 1 ? '' : 's'} assigned to you (${confirmed.documentNo}).`,
            assetDocumentId: confirmed.id,
          },
          { skipEntityCheck: true, context: 'asset-documents.confirmHandover' },
        );
      }
    } else if (document.type === AssetDocumentType.CLEARANCE) {
      const clearedAssets = await this.prisma.asset.findMany({
        where: { id: { in: assetIds } },
        select: { id: true, assetCode: true, name: true, condition: true },
      });
      const codes = clearedAssets.slice(0, 5).map((row) => row.assetCode);
      const damaged = clearedAssets.filter(
        (row) =>
          (conditionsMap[row.id] ?? row.condition) === AssetCondition.DAMAGED ||
          row.condition === AssetCondition.DAMAGED,
      );
      const damagedLine = damaged.length
        ? ` Damaged: ${damaged
            .map((row) => `${row.assetCode} (${row.name})`)
            .join(', ')}.`
        : '';
      await this.notifyHr({
        type: NotificationType.ASSET_CLEARANCE,
        title: damaged.length
          ? 'Asset clearance completed (damage reported)'
          : 'Asset clearance completed',
        message: `${formatPersonName(confirmed.issuedBy)} cleared ${assetIds.length} asset${assetIds.length === 1 ? '' : 's'} for ${formatPersonName(confirmed.employee)} (${confirmed.documentNo}${codes.length ? `: ${codes.join(', ')}` : ''}${assetIds.length > codes.length ? '…' : ''}).${damagedLine}`,
        assetDocumentId: confirmed.id,
        excludeUserId: dto.actorUserId,
      });
      if (confirmed.employeeId && confirmed.employeeId !== dto.actorUserId) {
        await this.notifications.safeCreate(
          {
            userId: confirmed.employeeId,
            type: NotificationType.ASSET_CLEARANCE,
            title: 'Asset clearance confirmed',
            message: `${formatPersonName(confirmed.issuedBy)} confirmed your clearance (${confirmed.documentNo}) for ${assetIds.length} asset${assetIds.length === 1 ? '' : 's'}.`,
            assetDocumentId: confirmed.id,
          },
          {
            skipEntityCheck: true,
            context: 'asset-documents.confirmClearance',
          },
        );
      }
    } else if (document.type === AssetDocumentType.RETURN) {
      await this.notifyHr({
        type: NotificationType.ASSET_RETURN,
        title: 'Asset return recorded',
        message: `${formatPersonName(confirmed.issuedBy)} recorded return ${confirmed.documentNo} for ${formatPersonName(confirmed.employee)} (${assetIds.length} asset${assetIds.length === 1 ? '' : 's'}).`,
        assetDocumentId: confirmed.id,
        excludeUserId: dto.actorUserId,
      });
      if (confirmed.employeeId && confirmed.employeeId !== dto.actorUserId) {
        await this.notifications.safeCreate(
          {
            userId: confirmed.employeeId,
            type: NotificationType.ASSET_RETURN,
            title: 'Asset return confirmed',
            message: `${formatPersonName(confirmed.issuedBy)} confirmed your return (${confirmed.documentNo}) for ${assetIds.length} asset${assetIds.length === 1 ? '' : 's'}.`,
            assetDocumentId: confirmed.id,
          },
          { skipEntityCheck: true, context: 'asset-documents.confirmReturn' },
        );
      }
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
    const conditionsMap = asConditionsMap(document.conditions);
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
    return {
      ...document,
      assets: assets.map((asset) => ({
        ...asset,
        condition: conditionsMap[asset.id] ?? asset.condition,
      })),
    };
  }

  private async nextDocumentNo(type: AssetDocumentType) {
    const year = new Date().getFullYear();
    const prefix = `${PREFIX[type]}-${year}-`;
    if (typeof this.prisma.$queryRaw === 'function') {
      const pattern = `^${PREFIX[type]}-${year}-([0-9]+)$`;
      const rows = await this.prisma.$queryRaw<
        Array<{ max_seq: number | string | null }>
      >`
        SELECT MAX(substring("documentNo" FROM ${pattern})::int) AS max_seq
        FROM "asset_documents"
        WHERE "documentNo" LIKE ${`${prefix}%`}
      `;
      const seq = Number(rows[0]?.max_seq ?? 0) + 1;
      return `${prefix}${String(seq).padStart(3, '0')}`;
    }
    const latest = await this.prisma.assetDocument.findFirst({
      where: { documentNo: { startsWith: prefix } },
      orderBy: { createdAt: 'desc' },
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

  private async assignBatch(
    tx: Prisma.TransactionClient,
    input: {
      assetIds: string[];
      userId: string;
      actorUserId: string;
      actorRole: Role;
      notes?: string | null;
      conditionsMap: Record<string, AssetCondition>;
      documentId: string;
      documentNo: string;
      linkedTicketId?: string | null;
      linkedTicketNo?: string | null;
    },
  ) {
    if (input.assetIds.length === 0) return;
    // Lock target assets in deterministic sorted order to prevent concurrent double-assigns and deadlocks.
    const sortedAssetIds = [...new Set(input.assetIds)].sort();
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`
        SELECT id FROM "assets"
        WHERE id = ANY(${sortedAssetIds}::text[])
        ORDER BY id
        FOR UPDATE
      `;
    }
    const [employee, assets, activeHolds, activeAssignments] =
      await Promise.all([
        this.requireEmployee(input.userId, tx),
        tx.asset.findMany({
          where: { id: { in: input.assetIds } },
          select: { id: true, assetCode: true, category: true, status: true },
        }),
        tx.onboardingAssetHold.findMany({
          where: {
            assetId: { in: input.assetIds },
            releasedAt: null,
            convertedAt: null,
          },
          select: { assetId: true },
        }),
        tx.assetAssignment.findMany({
          where: { assetId: { in: input.assetIds }, returnedAt: null },
          select: { assetId: true },
        }),
      ]);

    if (INACTIVE_EMPLOYMENT_STATUSES.includes(employee.status)) {
      throw new BadRequestException(
        'Cannot assign assets to an exited or inactive staff member',
      );
    }

    const assetById = new Map(assets.map((row) => [row.id, row]));
    const heldIds = new Set(activeHolds.map((row) => row.assetId));
    const assignedIds = new Set(activeAssignments.map((row) => row.assetId));

    for (const assetId of input.assetIds) {
      const asset = assetById.get(assetId);
      if (!asset) throw new BadRequestException('Asset not found');
      this.assertManager(input.actorRole, asset.category);
      if (asset.status !== AssetStatus.AVAILABLE) {
        throw new BadRequestException(
          `${asset.assetCode} is no longer available — refresh and try again`,
        );
      }
      if (heldIds.has(asset.id)) {
        throw new BadRequestException(
          `${asset.assetCode} is held for an onboarding employee`,
        );
      }
      if (assignedIds.has(asset.id)) {
        throw new BadRequestException(
          `${asset.assetCode} already has an active assignment`,
        );
      }
    }

    const trimmedNotes = input.notes?.trim() || null;
    await tx.assetAssignment.createMany({
      data: input.assetIds.map((assetId) => ({
        assetId,
        userId: employee.id,
        assignedById: input.actorUserId,
        linkedTicketId: input.linkedTicketId ?? null,
        notes: trimmedNotes,
      })),
    });

    // Group asset updates by condition so common cases stay O(1) updateMany calls
    const byCondition = new Map<AssetCondition | 'UNCHANGED', string[]>();
    for (const assetId of input.assetIds) {
      const key = input.conditionsMap[assetId] ?? 'UNCHANGED';
      const bucket = byCondition.get(key) ?? [];
      bucket.push(assetId);
      byCondition.set(key, bucket);
    }
    for (const [condKey, ids] of byCondition.entries()) {
      await tx.asset.updateMany({
        where: { id: { in: ids } },
        data: {
          status: AssetStatus.ASSIGNED,
          currentDepartmentId: employee.departmentId,
          ...(condKey !== 'UNCHANGED' ? { condition: condKey } : {}),
        },
      });
    }

    const employeeName = formatPersonName(employee);
    const ticketSuffix = input.linkedTicketNo
      ? ` · ${input.linkedTicketNo}`
      : '';
    await tx.assetMovement.createMany({
      data: input.assetIds.map((assetId) => {
        const asset = assetById.get(assetId)!;
        return {
          assetId,
          type: AssetMovementType.ASSIGNED,
          description: `Assigned ${asset.assetCode} to ${employeeName} (${input.documentNo}${ticketSuffix})`,
          actorId: input.actorUserId,
          metadata: {
            userId: employee.id,
            documentId: input.documentId,
            documentNo: input.documentNo,
            linkedTicketId: input.linkedTicketId ?? null,
            linkedTicketNo: input.linkedTicketNo ?? null,
          },
        };
      }),
    });
  }

  private async returnBatch(
    tx: Prisma.TransactionClient,
    input: {
      assignmentIds: string[];
      category: AssetCategory;
      actorUserId: string;
      actorRole: Role;
      notes?: string | null;
      conditionsMap: Record<string, AssetCondition>;
      documentId: string;
      documentNo: string;
      linkedTicketId?: string | null;
      linkedTicketNo?: string | null;
    },
  ) {
    this.assertManager(input.actorRole, input.category);
    const [assignments, stockDepartmentId] = await Promise.all([
      tx.assetAssignment.findMany({
        where: { id: { in: input.assignmentIds } },
        include: {
          asset: {
            select: { id: true, assetCode: true, category: true, status: true },
          },
        },
      }),
      this.stockDepartmentId(input.category, tx),
    ]);

    if (assignments.length !== input.assignmentIds.length) {
      throw new BadRequestException('One or more assignments were not found');
    }
    const open = assignments.filter((row) => !row.returnedAt);
    if (open.length === 0) return;

    for (const row of open) {
      this.assertManager(input.actorRole, row.asset.category);
    }

    const now = new Date();
    const trimmedNotes = input.notes?.trim() || null;
    await tx.assetAssignment.updateMany({
      where: { id: { in: open.map((row) => row.id) }, returnedAt: null },
      data: {
        returnedAt: now,
        ...(input.linkedTicketId
          ? { returnTicketId: input.linkedTicketId }
          : {}),
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      },
    });

    const assetIds = [...new Set(open.map((row) => row.assetId))];
    const stillActiveRows = await tx.assetAssignment.findMany({
      where: { assetId: { in: assetIds }, returnedAt: null },
      select: {
        assetId: true,
        departmentId: true,
        user: { select: { departmentId: true } },
      },
    });
    const stillActiveByAsset = new Map<string, string | null>();
    for (const row of stillActiveRows) {
      if (!stillActiveByAsset.has(row.assetId)) {
        stillActiveByAsset.set(
          row.assetId,
          row.departmentId ?? row.user?.departmentId ?? stockDepartmentId,
        );
      }
    }

    const assetById = new Map(open.map((row) => [row.assetId, row.asset]));
    // Group updates by (status, dept, condition) to stay batched
    const updateGroups = new Map<
      string,
      {
        data: Prisma.AssetUncheckedUpdateManyInput;
        ids: string[];
      }
    >();
    for (const assetId of assetIds) {
      const asset = assetById.get(assetId)!;
      const hasOtherActive = stillActiveByAsset.has(assetId);
      const nextDept = hasOtherActive
        ? stillActiveByAsset.get(assetId)!
        : stockDepartmentId;
      const keepStatus =
        asset.status === AssetStatus.UNDER_REPAIR ||
        asset.status === AssetStatus.RETIRED;
      const nextStatus = keepStatus
        ? undefined
        : hasOtherActive
          ? AssetStatus.ASSIGNED
          : AssetStatus.AVAILABLE;
      const nextCond = input.conditionsMap[assetId];
      const key = `${nextStatus ?? 'KEEP'}|${nextDept ?? ''}|${nextCond ?? 'KEEP'}`;
      const existingGroup = updateGroups.get(key);
      if (existingGroup) {
        existingGroup.ids.push(assetId);
      } else {
        updateGroups.set(key, {
          ids: [assetId],
          data: {
            ...(nextStatus ? { status: nextStatus } : {}),
            currentDepartmentId: nextDept,
            ...(nextCond ? { condition: nextCond } : {}),
          },
        });
      }
    }
    for (const group of updateGroups.values()) {
      await tx.asset.updateMany({
        where: { id: { in: group.ids } },
        data: group.data,
      });
    }

    const returnTicketSuffix = input.linkedTicketNo
      ? ` · ${input.linkedTicketNo}`
      : '';
    await tx.assetMovement.createMany({
      data: open.map((assignment) => ({
        assetId: assignment.assetId,
        type: AssetMovementType.RETURNED,
        description: `Returned ${assignment.asset.assetCode} (${input.documentNo}${returnTicketSuffix})`,
        actorId: input.actorUserId,
        metadata: {
          userId: assignment.userId,
          assignmentId: assignment.id,
          documentId: input.documentId,
          documentNo: input.documentNo,
          linkedTicketId: input.linkedTicketId ?? null,
          linkedTicketNo: input.linkedTicketNo ?? null,
        },
      })),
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
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });
    await this.notifications.createMany(
      hrs
        .filter((hr) => hr.id !== input.excludeUserId)
        .map((hr) => ({
          userId: hr.id,
          type: input.type,
          title: input.title,
          message: input.message,
          assetDocumentId: input.assetDocumentId,
        })),
    );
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
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireEmployee(
    userId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        fullName: true,
        firstName: true,
        lastName: true,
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

  private async stockDepartmentId(
    category: AssetCategory,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const code = category === AssetCategory.IT ? 'DI' : 'ADM-LOG';
    const department = await db.department.findFirst({
      where: {
        OR: [
          { code },
          {
            name:
              category === AssetCategory.IT
                ? 'Digital Infrastructure'
                : 'Admin & Logistics',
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

function asConditionsMap(value: unknown): Record<string, AssetCondition> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, AssetCondition> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (
      raw === AssetCondition.EXCELLENT ||
      raw === AssetCondition.GOOD ||
      raw === AssetCondition.FAIR ||
      raw === AssetCondition.DAMAGED
    ) {
      out[key] = raw;
    }
  }
  return out;
}

function buildConditionsMap(
  input: Array<{ assetId: string; condition: AssetCondition }> | undefined,
  assets: Array<{
    id: string;
    condition: AssetCondition;
    _count: { assignments: number };
  }>,
  type: AssetDocumentType,
): Record<string, AssetCondition> {
  const provided = new Map(
    (input ?? []).map((row) => [row.assetId.trim(), row.condition]),
  );
  const map: Record<string, AssetCondition> = {};
  for (const asset of assets) {
    const chosen = provided.get(asset.id);
    if (chosen) {
      map[asset.id] = chosen;
      continue;
    }
    if (type === AssetDocumentType.HANDOVER) {
      map[asset.id] =
        asset._count.assignments === 0
          ? AssetCondition.EXCELLENT
          : AssetCondition.GOOD;
    } else {
      map[asset.id] = asset.condition;
    }
  }
  return map;
}
