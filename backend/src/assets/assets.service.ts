import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetCondition,
  AssetManagedBy,
  AssetMovementType,
  AssetStatus,
  NotificationType,
  Prisma,
  RepairStatus,
  Role,
  TicketStatus,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { INACTIVE_EMPLOYMENT_STATUSES } from '../common/exit-cleanup';
import { formatPersonName } from '../common/person-name';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  builtinShortCode,
  builtinTypesFor,
  categoryPrefix,
  claimShortCode,
  deriveShortCode,
  formatAssetCode,
  isBuiltinType,
  shortCodesInUse,
  parseSequence,
} from './asset-code.util';
import { AssignAssetDto } from './dto/assign-asset.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { CreateAssetTypeDto } from './dto/create-asset-type.dto';
import { CreateRepairDto } from './dto/create-repair.dto';
import { DeleteAssetTypeQueryDto } from './dto/delete-asset-type-query.dto';
import { ExportAssetsQueryDto } from './dto/export-assets-query.dto';
import { FindAssetTypesQueryDto } from './dto/find-asset-types-query.dto';
import { FindAssetsQueryDto } from './dto/find-assets-query.dto';
import { FindAssignmentsQueryDto } from './dto/find-assignments-query.dto';
import { FindMovementsQueryDto } from './dto/find-movements-query.dto';
import { FindRepairsQueryDto } from './dto/find-repairs-query.dto';
import { IssueScotSealDto } from './dto/issue-scot-seal.dto';
import { NextAssetCodeQueryDto } from './dto/next-asset-code-query.dto';
import { ReturnAssignmentDto } from './dto/return-assignment.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { UpdateAssetTypeDto } from './dto/update-asset-type.dto';
import { UpdateRepairDto } from './dto/update-repair.dto';
import {
  ScotAssetsDbService,
  type ScotAssetsEmployeeAssetRow,
} from './scot-assets-db.service';

const staffSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  employeeId: true,
  email: true,
  role: true,
  department: {
    select: { id: true, name: true, code: true },
  },
} satisfies Prisma.UserSelect;

const ticketSelect = {
  id: true,
  ticketNo: true,
  title: true,
  status: true,
} satisfies Prisma.TicketSelect;

const departmentSelect = {
  id: true,
  name: true,
  code: true,
} satisfies Prisma.DepartmentSelect;

const classroomSelect = {
  id: true,
  name: true,
  location: true,
} satisfies Prisma.ClassroomSelect;

const assignmentSelect = {
  id: true,
  assetId: true,
  userId: true,
  departmentId: true,
  classroomId: true,
  assignedAt: true,
  returnedAt: true,
  isTemporary: true,
  assignedById: true,
  repairRecordId: true,
  linkedTicketId: true,
  returnTicketId: true,
  notes: true,
  createdAt: true,
  user: { select: staffSelect },
  department: { select: departmentSelect },
  classroom: { select: classroomSelect },
  assignedBy: { select: staffSelect },
  linkedTicket: { select: ticketSelect },
  returnTicket: { select: ticketSelect },
  asset: {
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      status: true,
      managedBy: true,
    },
  },
} satisfies Prisma.AssetAssignmentSelect;

const repairSelect = {
  id: true,
  assetId: true,
  linkedTicketId: true,
  reportedById: true,
  faultDescription: true,
  repairType: true,
  supplier: true,
  status: true,
  partsReplaced: true,
  startedAt: true,
  completedAt: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  reportedBy: { select: staffSelect },
  linkedTicket: { select: ticketSelect },
  asset: {
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      status: true,
      managedBy: true,
    },
  },
} satisfies Prisma.RepairRecordSelect;

const sealSelect = {
  id: true,
  assetId: true,
  sealNumber: true,
  appliedDate: true,
  validUntil: true,
  notes: true,
  isActive: true,
  appliedById: true,
  repairRecordId: true,
  createdAt: true,
  appliedBy: { select: staffSelect },
} satisfies Prisma.ScotWarrantySealSelect;

const assetSelect = {
  id: true,
  assetCode: true,
  name: true,
  category: true,
  type: true,
  brand: true,
  model: true,
  serialNumber: true,
  specifications: true,
  condition: true,
  status: true,
  purchaseDate: true,
  notes: true,
  deletionReason: true,
  managedBy: true,
  currentDepartmentId: true,
  currentDepartment: { select: departmentSelect },
  hasManufacturerWarranty: true,
  warrantyStartDate: true,
  warrantyEndDate: true,
  warrantyVendor: true,
  warrantyNotes: true,
  invoiceNumber: true,
  invoiceVendor: true,
  invoicePhysicalLocation: true,
  createdAt: true,
  updatedAt: true,
  assignments: {
    where: { returnedAt: null },
    orderBy: { assignedAt: 'desc' },
    take: 1,
    select: assignmentSelect,
  },
  scotSeals: {
    orderBy: [
      { isActive: 'desc' },
      { appliedDate: 'desc' },
      { createdAt: 'desc' },
    ],
    take: 50,
    select: sealSelect,
  },
  _count: { select: { assignments: true, repairs: true } },
} satisfies Prisma.AssetSelect;

@Injectable()
export class AssetsService {
  private readonly syncedTypeCategories = new Set<AssetCategory>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly scotAssetsDb?: ScotAssetsDbService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async listTypes(query: FindAssetTypesQueryDto) {
    const category = query.category;
    const includeInactive = Boolean(query.includeInactive);

    if (!this.syncedTypeCategories.has(category)) {
      await this.syncOrphanCustomTypes(category);
      this.syncedTypeCategories.add(category);
    }

    const [customRows, assetCounts] = await Promise.all([
      this.prisma.assetCustomType.findMany({
        where: {
          category,
          ...(includeInactive ? {} : { isActive: true }),
        },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          shortCode: true,
          isActive: true,
        },
      }),
      this.prisma.asset.groupBy({
        by: ['type'],
        where: { category },
        _count: { _all: true },
      }),
    ]);

    const countByType = new Map(
      assetCounts.map((row) => [row.type.toLowerCase(), row._count._all]),
    );

    const builtin = builtinTypesFor(category).map((name) => ({
      id: null as string | null,
      name,
      shortCode: builtinShortCode(category, name),
      source: 'builtin' as const,
      isActive: true,
      assetCount: countByType.get(name.toLowerCase()) ?? 0,
      canDelete: false,
    }));

    const custom = customRows.map((row) => {
      const assetCount = countByType.get(row.name.toLowerCase()) ?? 0;
      return {
        id: row.id,
        name: row.name,
        shortCode: row.shortCode,
        source: 'custom' as const,
        isActive: row.isActive,
        assetCount,
        canDelete: assetCount === 0,
      };
    });

    return {
      category,
      types: [
        ...builtin,
        ...custom,
        {
          id: null,
          name: 'Other',
          shortCode: null,
          source: 'other' as const,
          isActive: true,
          assetCount: 0,
          canDelete: false,
        },
      ],
    };
  }

  async createType(dto: CreateAssetTypeDto) {
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, dto.category);

    const name = dto.name.trim();
    if (!name || name.toLowerCase() === 'other') {
      throw new BadRequestException('Enter a valid type name');
    }
    if (isBuiltinType(dto.category, name)) {
      throw new BadRequestException(
        'That type already exists as a built-in type',
      );
    }

    const existing = await this.prisma.assetCustomType.findFirst({
      where: {
        category: dto.category,
        name: { equals: name, mode: 'insensitive' },
      },
    });
    if (existing) {
      throw new ConflictException(
        'A custom type with that name already exists',
      );
    }

    const shortCode = dto.shortCode?.trim()
      ? dto.shortCode.trim().toUpperCase()
      : await this.allocateShortCode(dto.category, deriveShortCode(name));

    try {
      const row = await this.prisma.assetCustomType.create({
        data: {
          category: dto.category,
          name,
          shortCode,
          isActive: true,
        },
      });
      return this.typeResponse(row, 0);
    } catch (error) {
      throw uniqueOrThrow(error, 'Short code already in use for this category');
    }
  }

  async updateType(id: string, dto: UpdateAssetTypeDto) {
    const existing = await this.requireCustomType(id);
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, existing.category);

    const nextName = dto.name?.trim();
    if (nextName) {
      if (nextName.toLowerCase() === 'other') {
        throw new BadRequestException('Enter a valid type name');
      }
      if (isBuiltinType(existing.category, nextName)) {
        throw new BadRequestException(
          'That name conflicts with a built-in type',
        );
      }
      const clash = await this.prisma.assetCustomType.findFirst({
        where: {
          category: existing.category,
          name: { equals: nextName, mode: 'insensitive' },
          NOT: { id },
        },
      });
      if (clash) {
        throw new ConflictException(
          'A custom type with that name already exists',
        );
      }
    }

    const nextShort = dto.shortCode?.trim().toUpperCase();
    if (nextShort) {
      const clash = await this.prisma.assetCustomType.findFirst({
        where: {
          category: existing.category,
          shortCode: { equals: nextShort, mode: 'insensitive' },
          NOT: { id },
        },
      });
      if (clash) {
        throw new ConflictException(
          'Short code already in use for this category',
        );
      }
      const builtinClash = builtinTypesFor(existing.category).some(
        (name) =>
          builtinShortCode(existing.category, name)?.toUpperCase() ===
          nextShort,
      );
      if (builtinClash) {
        throw new ConflictException(
          'Short code conflicts with a built-in type',
        );
      }
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.assetCustomType.update({
          where: { id },
          data: {
            ...(nextName ? { name: nextName } : {}),
            ...(nextShort ? { shortCode: nextShort } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });

        if (nextName && nextName !== existing.name) {
          await tx.asset.updateMany({
            where: {
              category: existing.category,
              type: { equals: existing.name, mode: 'insensitive' },
            },
            data: { type: nextName },
          });
          await tx.facilityType.updateMany({
            where: {
              category: existing.category,
              assetType: { equals: existing.name, mode: 'insensitive' },
            },
            data: { assetType: nextName },
          });
        }

        return row;
      });

      const assetCount = await this.countAssetsForType(
        existing.category,
        updated.name,
      );
      return this.typeResponse(updated, assetCount);
    } catch (error) {
      throw uniqueOrThrow(error, 'Could not update asset type');
    }
  }

  async deleteType(id: string, query: DeleteAssetTypeQueryDto) {
    const existing = await this.requireCustomType(id);
    await this.requireActor(query.actorUserId);
    this.assertManager(query.actorRole, existing.category);

    const assetCount = await this.countAssetsForType(
      existing.category,
      existing.name,
    );
    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this type. ${assetCount} asset${assetCount === 1 ? ' is' : 's are'} using it.`,
      );
    }

    await this.prisma.assetCustomType.delete({ where: { id } });
    return { ok: true };
  }

  async nextCode(query: NextAssetCodeQueryDto) {
    const typeName = query.type.trim();
    if (!typeName || typeName.toLowerCase() === 'other') {
      throw new BadRequestException('Select a concrete asset type first');
    }

    const shortCode = await this.resolveShortCode(query.category, typeName);
    const prefix = `${categoryPrefix(query.category)}-${shortCode}-`;
    let max = 0;

    if (typeof this.prisma.$queryRaw === 'function') {
      const pattern = `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([0-9]+)$`;
      const rows = await this.prisma.$queryRaw<
        Array<{ max_seq: number | string | null }>
      >`
        SELECT MAX(substring(UPPER("assetCode") FROM ${pattern})::int) AS max_seq
        FROM "assets"
        WHERE UPPER("assetCode") LIKE ${`${prefix.toUpperCase()}%`}
      `;
      max = Number(rows[0]?.max_seq ?? 0) || 0;
    } else {
      const existing = await this.prisma.asset.findMany({
        where: {
          assetCode: { startsWith: prefix, mode: 'insensitive' },
        },
        select: { assetCode: true },
      });
      for (const row of existing) {
        const sequence = parseSequence(row.assetCode, prefix);
        if (sequence != null) max = Math.max(max, sequence);
      }
    }

    const nextNumber = max + 1;
    return {
      category: query.category,
      type: typeName,
      shortCode,
      nextNumber,
      assetCode: formatAssetCode(query.category, shortCode, nextNumber),
    };
  }

  async create(dto: CreateAssetDto) {
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, dto.category);

    const status = dto.status ?? AssetStatus.AVAILABLE;
    if (
      status === AssetStatus.ASSIGNED ||
      status === AssetStatus.UNDER_REPAIR
    ) {
      throw new BadRequestException(
        'New assets must start as AVAILABLE or RETIRED',
      );
    }

    const typeName = dto.type.trim();
    let assetCode = dto.assetCode.trim().toUpperCase();
    if (!assetCode) {
      const generated = await this.nextCode({
        category: dto.category,
        type: typeName,
      });
      assetCode = generated.assetCode;
    }

    const duplicate = await this.prisma.asset.findUnique({
      where: { assetCode },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('Asset code already exists');
    }

    const stockDepartmentId = await this.stockDepartmentId(dto.category);

    try {
      const asset = await this.prisma.asset.create({
        data: {
          assetCode,
          name: dto.name.trim(),
          category: dto.category,
          type: typeName,
          brand: dto.brand.trim(),
          model: dto.model.trim(),
          serialNumber: dto.serialNumber.trim(),
          specifications: toJson(dto.specifications),
          condition: dto.condition,
          status,
          purchaseDate: dayStart(dto.purchaseDate),
          notes: dto.notes?.trim() || null,
          managedBy: managedByFor(dto.category),
          currentDepartmentId: stockDepartmentId,
          ...warrantyInvoiceCreateData(dto),
        },
        select: assetSelect,
      });

      await this.persistCustomType(dto.category, typeName);

      await this.recordMovement({
        assetId: asset.id,
        type: AssetMovementType.CREATED,
        description: `Asset ${asset.assetCode} registered`,
        actorId: dto.actorUserId,
        metadata: { status: asset.status, category: asset.category },
      });

      return asset;
    } catch (error) {
      throw uniqueOrThrow(error, 'Asset code already exists');
    }
  }

  async findAll(query: FindAssetsQueryDto) {
    const search = query.search?.trim();
    const rows = await this.prisma.asset.findMany({
      where: {
        ...(query.category ? { category: query.category } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.managedBy ? { managedBy: query.managedBy } : {}),
        ...(query.type
          ? { type: { equals: query.type, mode: 'insensitive' } }
          : {}),
        ...(query.userId
          ? {
              assignments: { some: { userId: query.userId, returnedAt: null } },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { assetCode: { contains: search, mode: 'insensitive' } },
                { name: { contains: search, mode: 'insensitive' } },
                { serialNumber: { contains: search, mode: 'insensitive' } },
                { brand: { contains: search, mode: 'insensitive' } },
                { model: { contains: search, mode: 'insensitive' } },
                { type: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: assetSelect,
      orderBy: [{ category: 'asc' }, { assetCode: 'asc' }],
      take: 2500,
    });
    const synced = await this.withConsistentAssignmentStatuses(rows);

    // Only query sibling scot-assets when the employee has no synced rows yet in scot-database.
    if (
      query.userId &&
      synced.length === 0 &&
      this.scotAssetsDb?.isConfigured()
    ) {
      return this.mergeScotAssetsForEmployee(synced, query);
    }
    return synced;
  }

  async getTonerInventory() {
    if (!this.scotAssetsDb?.isConfigured()) {
      return { available: false, stock: [], transactions: [] };
    }
    return this.scotAssetsDb.getTonerInventory();
  }

  /**
   * Single-query export payload for IT / Admin Excel reports across ALL asset
   * states (Available, Assigned, Under Repair, Damaged, Retired) sorted by
   * Employee No ascending, including active SCOT warranty seals and history.
   */
  async exportAssets(query: ExportAssetsQueryDto) {
    const rawType = query.type?.trim();
    const filterType =
      rawType && rawType.toUpperCase() !== 'ALL' ? rawType : null;

    const assets = await this.prisma.asset.findMany({
      where: {
        category: query.category,
        ...(filterType
          ? { type: { equals: filterType, mode: 'insensitive' } }
          : {}),
      },
      select: {
        id: true,
        assetCode: true,
        name: true,
        category: true,
        type: true,
        brand: true,
        model: true,
        serialNumber: true,
        condition: true,
        status: true,
        deletionReason: true,
        notes: true,
        currentDepartment: { select: { name: true } },
        assignments: {
          where: { returnedAt: null },
          orderBy: { assignedAt: 'desc' },
          take: 1,
          select: {
            assignedAt: true,
            isTemporary: true,
            user: {
              select: {
                employeeId: true,
                fullName: true,
                firstName: true,
                lastName: true,
                department: { select: { name: true } },
              },
            },
            department: { select: { name: true } },
            classroom: { select: { name: true, location: true } },
            linkedTicket: { select: { ticketNo: true } },
          },
        },
        scotSeals: {
          orderBy: [
            { isActive: 'desc' },
            { appliedDate: 'desc' },
            { createdAt: 'desc' },
          ],
          take: 5,
          select: {
            sealNumber: true,
            isActive: true,
            appliedDate: true,
            validUntil: true,
          },
        },
        movements: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            type: true,
            description: true,
            createdAt: true,
          },
        },
        repairs: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            status: true,
            faultDescription: true,
            repairType: true,
            createdAt: true,
            completedAt: true,
            linkedTicket: { select: { ticketNo: true } },
          },
        },
      },
      take: 2500,
    });

    const summary = {
      total: assets.length,
      assigned: 0,
      available: 0,
      underRepair: 0,
      damaged: 0,
      retired: 0,
    };

    const rows = assets.map((asset) => {
      const activeAsg = asset.assignments[0] ?? null;
      const empUser = activeAsg?.user ?? null;
      const employeeNo = empUser?.employeeId?.trim() || null;
      const employeeName = empUser
        ? formatPersonName(empUser)
        : activeAsg?.department?.name
          ? `${activeAsg.department.name} (Dept)`
          : activeAsg?.classroom?.name
            ? `${activeAsg.classroom.name} · ${activeAsg.classroom.location} (Room)`
            : null;
      const department =
        empUser?.department?.name ??
        activeAsg?.department?.name ??
        (activeAsg?.classroom
          ? `${activeAsg.classroom.location} · ${activeAsg.classroom.name}`
          : null) ??
        asset.currentDepartment?.name ??
        (asset.category === AssetCategory.IT ? 'Stock - DI' : 'Stock - Admin');

      let stateLabel: string;
      if (asset.status === AssetStatus.RETIRED) {
        stateLabel = 'Retired';
        summary.retired += 1;
      } else if (asset.status === AssetStatus.UNDER_REPAIR) {
        stateLabel = 'Under Repair';
        summary.underRepair += 1;
      } else if (asset.condition === AssetCondition.DAMAGED) {
        stateLabel =
          asset.status === AssetStatus.ASSIGNED
            ? 'Assigned (Damaged)'
            : 'Damaged';
        summary.damaged += 1;
        if (asset.status === AssetStatus.ASSIGNED) summary.assigned += 1;
      } else if (asset.status === AssetStatus.ASSIGNED) {
        stateLabel = activeAsg?.isTemporary ? 'Assigned (Temp)' : 'Assigned';
        summary.assigned += 1;
      } else {
        stateLabel = 'Available';
        summary.available += 1;
      }

      const activeSeal = asset.scotSeals.find((s) => s.isActive);
      const sealNo = activeSeal
        ? activeSeal.sealNumber
        : asset.scotSeals.length > 0
          ? `${asset.scotSeals[0].sealNumber} (Previous)`
          : '';

      const historyLines: string[] = [];
      for (const m of asset.movements) {
        const d = m.createdAt.toISOString().slice(0, 10);
        historyLines.push(`${d} · ${m.description}`);
      }
      for (const rep of asset.repairs) {
        const d = rep.createdAt.toISOString().slice(0, 10);
        const tk = rep.linkedTicket?.ticketNo
          ? ` [${rep.linkedTicket.ticketNo}]`
          : '';
        historyLines.push(
          `${d} · Repair (${rep.status.replaceAll('_', ' ')})${tk}: ${rep.faultDescription}`,
        );
      }
      if (asset.deletionReason?.trim()) {
        historyLines.push(`Retired reason: ${asset.deletionReason.trim()}`);
      }

      return {
        id: asset.id,
        employeeNo,
        employeeName,
        department,
        assetType: asset.type,
        assetCode: asset.assetCode,
        assetName: asset.name,
        brand: asset.brand,
        model: asset.model,
        serialNumber: asset.serialNumber,
        status: asset.status,
        condition: asset.condition,
        stateLabel,
        sealNo,
        history: historyLines.join('\n'),
      };
    });

    // Sort by Employee No natural ascending:
    // 1) Pure numeric IDs ascending (1, 2, ..., 13, ..., 157)
    // 2) Alphanumeric IDs ascending (T1, T10, T11, ...)
    // 3) Unassigned items ordered by state then assetCode ascending
    const stateRank = (label: string) => {
      if (label.startsWith('Assigned')) return 1;
      if (label === 'Available') return 2;
      if (label === 'Under Repair') return 3;
      if (label === 'Damaged') return 4;
      if (label === 'Retired') return 5;
      return 6;
    };

    const empNoSortKey = (raw: string | null) => {
      if (!raw) return { bucket: 2, num: Number.MAX_SAFE_INTEGER, str: '' };
      const trimmed = raw.trim().toUpperCase();
      if (/^\d+$/.test(trimmed)) {
        return { bucket: 0, num: Number.parseInt(trimmed, 10), str: trimmed };
      }
      const alphaNum = trimmed.match(/^([A-Z-]+?)(\d+)$/);
      if (alphaNum) {
        return {
          bucket: 1,
          num: Number.parseInt(alphaNum[2], 10),
          str: alphaNum[1],
        };
      }
      return { bucket: 1, num: Number.MAX_SAFE_INTEGER, str: trimmed };
    };

    rows.sort((a, b) => {
      const ka = empNoSortKey(a.employeeNo);
      const kb = empNoSortKey(b.employeeNo);
      if (ka.bucket !== kb.bucket) return ka.bucket - kb.bucket;
      if (ka.bucket === 0 && ka.num !== kb.num) return ka.num - kb.num;
      if (ka.bucket === 1) {
        const cmp = ka.str.localeCompare(kb.str);
        if (cmp !== 0) return cmp;
        if (ka.num !== kb.num) return ka.num - kb.num;
      }
      if (ka.bucket === 2) {
        const sr = stateRank(a.stateLabel) - stateRank(b.stateLabel);
        if (sr !== 0) return sr;
      }
      return a.assetCode.localeCompare(b.assetCode);
    });

    return {
      category: query.category,
      type: filterType ?? 'ALL',
      exportedAt: new Date().toISOString(),
      summary,
      rows,
    };
  }

  async findOne(id: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      select: {
        ...assetSelect,
        repairs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: repairSelect,
        },
      },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }
    const [synced] = await this.withConsistentAssignmentStatuses([asset]);
    return synced;
  }

  async update(id: string, dto: UpdateAssetDto) {
    const existing = await this.requireAsset(id);
    await this.requireActor(dto.actorUserId);
    const nextCategory = dto.category ?? existing.category;
    this.assertManager(dto.actorRole, nextCategory);
    this.assertManager(dto.actorRole, existing.category);

    if (dto.status === AssetStatus.ASSIGNED) {
      const active = await this.activeAssignment(id);
      if (!active) {
        throw new BadRequestException(
          'Cannot mark ASSIGNED without an active assignment',
        );
      }
    }
    if (
      dto.status === AssetStatus.RETIRED ||
      dto.status === AssetStatus.AVAILABLE
    ) {
      const [active, activeHold, openRepair] = await Promise.all([
        this.activeAssignment(id),
        this.prisma.onboardingAssetHold.findFirst({
          where: { assetId: id, releasedAt: null, convertedAt: null },
          select: { id: true },
        }),
        this.prisma.repairRecord.findFirst({
          where: {
            assetId: id,
            status: { in: [RepairStatus.PENDING, RepairStatus.IN_PROGRESS] },
          },
          select: { id: true },
        }),
      ]);
      if (active) {
        throw new BadRequestException(
          `Cannot mark ${dto.status} while an active assignment exists — return the asset first`,
        );
      }
      if (activeHold) {
        throw new BadRequestException(
          `Cannot mark ${dto.status} while the asset is held for an onboarding candidate`,
        );
      }
      if (openRepair) {
        throw new BadRequestException(
          `Cannot mark ${dto.status} while an open repair record exists`,
        );
      }
    }

    try {
      const asset = await this.prisma.asset.update({
        where: { id },
        data: {
          ...(dto.assetCode !== undefined
            ? { assetCode: dto.assetCode.trim().toUpperCase() }
            : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.category ? { category: dto.category } : {}),
          ...(dto.type !== undefined ? { type: dto.type.trim() } : {}),
          ...(dto.brand !== undefined ? { brand: dto.brand.trim() } : {}),
          ...(dto.model !== undefined ? { model: dto.model.trim() } : {}),
          ...(dto.serialNumber !== undefined
            ? { serialNumber: dto.serialNumber.trim() }
            : {}),
          ...(dto.specifications !== undefined
            ? { specifications: toJson(dto.specifications) }
            : {}),
          ...(dto.condition ? { condition: dto.condition } : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.purchaseDate
            ? { purchaseDate: dayStart(dto.purchaseDate) }
            : {}),
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
          managedBy: managedByFor(nextCategory),
          ...warrantyInvoiceUpdateData(dto, existing),
        },
        select: assetSelect,
      });

      const movementType =
        dto.status === AssetStatus.RETIRED
          ? AssetMovementType.RETIRED
          : dto.status && dto.status !== existing.status
            ? AssetMovementType.STATUS_CHANGED
            : AssetMovementType.UPDATED;

      if (dto.type !== undefined) {
        await this.persistCustomType(nextCategory, dto.type.trim());
      }

      await this.recordMovement({
        assetId: id,
        type: movementType,
        description:
          movementType === AssetMovementType.RETIRED
            ? `Asset ${asset.assetCode} retired`
            : movementType === AssetMovementType.STATUS_CHANGED
              ? `Status changed from ${existing.status} to ${asset.status}`
              : `Asset ${asset.assetCode} updated`,
        actorId: dto.actorUserId,
        metadata: { from: existing.status, to: asset.status },
      });

      return asset;
    } catch (error) {
      throw uniqueOrThrow(error, 'Asset code already exists');
    }
  }

  async remove(
    id: string,
    actorUserId: string,
    actorRole: Role,
    reason?: string,
  ) {
    const asset = await this.requireAsset(id);
    await this.requireActor(actorUserId);
    this.assertManager(actorRole, asset.category);

    const activeHold = await this.prisma.onboardingAssetHold.findFirst({
      where: { assetId: id, releasedAt: null, convertedAt: null },
      select: { id: true },
    });
    if (activeHold) {
      throw new BadRequestException(
        'Cannot delete an asset held for an onboarding employee. Release the hold first.',
      );
    }

    if (asset.status !== AssetStatus.AVAILABLE) {
      if (asset.status === AssetStatus.ASSIGNED) {
        throw new BadRequestException(
          'Cannot delete an assigned asset. Return it first.',
        );
      }
      if (asset.status === AssetStatus.UNDER_REPAIR) {
        throw new BadRequestException(
          'Cannot delete an asset that is under repair. Complete or cancel the repair first.',
        );
      }
      if (asset.status === AssetStatus.RETIRED) {
        throw new BadRequestException('This asset is already retired');
      }
      throw new BadRequestException('Only AVAILABLE assets can be deleted');
    }

    const deletionReason = reason?.trim() || null;

    const updated = await this.prisma.asset.update({
      where: { id },
      data: {
        status: AssetStatus.RETIRED,
        deletionReason,
      },
      select: assetSelect,
    });

    await this.recordMovement({
      assetId: id,
      type: AssetMovementType.RETIRED,
      description: deletionReason
        ? `Asset ${updated.assetCode} soft-deleted: ${deletionReason}`
        : `Asset ${updated.assetCode} soft-deleted (retired)`,
      actorId: actorUserId,
      metadata: {
        from: AssetStatus.AVAILABLE,
        to: AssetStatus.RETIRED,
        softDelete: true,
        reason: deletionReason,
      },
    });

    return updated;
  }

  async assign(assetId: string, dto: AssignAssetDto) {
    const asset = await this.requireAsset(assetId);
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, asset.category);

    const userId = dto.userId?.trim() || null;
    const departmentId = dto.departmentId?.trim() || null;
    const classroomId = dto.classroomId?.trim() || null;
    const targetCount = [userId, departmentId, classroomId].filter(
      Boolean,
    ).length;
    if (targetCount !== 1) {
      throw new BadRequestException(
        'Assign to exactly one target: an employee, a department, or a room',
      );
    }

    let nextDepartmentId: string | null = null;
    if (departmentId) {
      if (dto.isTemporary) {
        throw new BadRequestException(
          'Temporary loans must be assigned to an employee',
        );
      }
      await this.requireDepartment(departmentId);
      nextDepartmentId = departmentId;
    } else if (classroomId) {
      if (dto.isTemporary) {
        throw new BadRequestException(
          'Temporary loans must be assigned to an employee',
        );
      }
      await this.requireClassroom(classroomId);
      nextDepartmentId = await this.stockDepartmentId(asset.category);
    } else if (userId) {
      const assignee = await this.requireUserWithDepartment(userId);
      nextDepartmentId = assignee.departmentId;
    }

    if (asset.status === AssetStatus.RETIRED) {
      throw new BadRequestException('Retired assets cannot be assigned');
    }

    const existing = await this.activeAssignment(assetId);
    if (existing) {
      throw new BadRequestException(
        'This asset already has an active assignment. Return it first.',
      );
    }

    const onboardingHold = await this.prisma.onboardingAssetHold.findFirst({
      where: { assetId, releasedAt: null, convertedAt: null },
      select: { id: true },
    });
    if (onboardingHold) {
      throw new BadRequestException(
        'This asset is held for an upcoming employee. Release that hold first.',
      );
    }

    if (dto.isTemporary && asset.status !== AssetStatus.AVAILABLE) {
      throw new BadRequestException(
        'Temporary replacements must be AVAILABLE assets',
      );
    }

    if (
      !dto.isTemporary &&
      asset.status !== AssetStatus.AVAILABLE &&
      asset.status !== AssetStatus.ASSIGNED
    ) {
      throw new BadRequestException(
        'Only AVAILABLE assets can be assigned (use a temporary loan during repair)',
      );
    }

    if (dto.repairRecordId) {
      const repair = await this.prisma.repairRecord.findUnique({
        where: { id: dto.repairRecordId },
        select: { id: true },
      });
      if (!repair) {
        throw new BadRequestException('Linked repair record was not found');
      }
    }

    let linkedTicket: { id: string; ticketNo: string } | null = null;
    if (dto.linkedTicketId?.trim()) {
      linkedTicket = await this.prisma.ticket.findUnique({
        where: { id: dto.linkedTicketId.trim() },
        select: { id: true, ticketNo: true },
      });
      if (!linkedTicket) {
        throw new BadRequestException('Linked Helpdesk ticket was not found');
      }
    }

    const nextCondition =
      dto.condition ?? (await this.defaultAssignCondition(assetId));

    const assignment = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT id FROM "assets" WHERE id = ${assetId} FOR UPDATE`;
      }

      const lockedAsset = await tx.asset.findUnique({
        where: { id: assetId },
        select: { status: true, assetCode: true },
      });
      if (!lockedAsset || lockedAsset.status === AssetStatus.RETIRED) {
        throw new BadRequestException('Retired assets cannot be assigned');
      }

      const activeNow = await tx.assetAssignment.findFirst({
        where: { assetId, returnedAt: null },
        select: { id: true },
      });
      if (activeNow) {
        throw new BadRequestException(
          'This asset already has an active assignment. Return it first.',
        );
      }

      const holdNow = await tx.onboardingAssetHold.findFirst({
        where: { assetId, releasedAt: null, convertedAt: null },
        select: { id: true },
      });
      if (holdNow) {
        throw new BadRequestException(
          'This asset is held for an upcoming employee. Release that hold first.',
        );
      }

      const created = await tx.assetAssignment.create({
        data: {
          assetId,
          userId,
          departmentId,
          classroomId,
          assignedById: dto.actorUserId,
          isTemporary: dto.isTemporary ?? false,
          repairRecordId: dto.repairRecordId || null,
          linkedTicketId: linkedTicket?.id ?? null,
          notes: dto.notes?.trim() || null,
        },
        select: assignmentSelect,
      });

      await tx.asset.update({
        where: { id: assetId },
        data: {
          status: AssetStatus.ASSIGNED,
          currentDepartmentId: nextDepartmentId,
          condition: nextCondition,
        },
      });

      const targetLabel = created.department?.name
        ? `department ${created.department.name}`
        : created.classroom
          ? `room ${created.classroom.name} (${created.classroom.location})`
          : created.user
            ? formatPersonName(created.user)
            : 'staff';
      const ticketSuffix = linkedTicket ? ` (${linkedTicket.ticketNo})` : '';

      await tx.assetMovement.create({
        data: {
          assetId,
          type: AssetMovementType.ASSIGNED,
          description: dto.isTemporary
            ? `Temporary assignment of ${asset.assetCode}${ticketSuffix}`
            : `Assigned ${asset.assetCode} to ${targetLabel}${ticketSuffix}`,
          actorId: dto.actorUserId,
          metadata: {
            userId,
            departmentId,
            classroomId,
            isTemporary: dto.isTemporary ?? false,
            repairRecordId: dto.repairRecordId || null,
            linkedTicketId: linkedTicket?.id ?? null,
            linkedTicketNo: linkedTicket?.ticketNo ?? null,
            condition: nextCondition,
          },
        },
      });

      return created;
    });

    if (this.notifications) {
      const recipientId =
        userId ??
        (departmentId
          ? await findActiveDepartmentHodId(
              this.prisma,
              departmentId,
              dto.actorUserId,
            )
          : null);
      if (recipientId && recipientId !== dto.actorUserId) {
        const ticketPart = linkedTicket ? ` (${linkedTicket.ticketNo})` : '';
        await this.notifications.safeCreate(
          {
            userId: recipientId,
            type: NotificationType.ASSET_ASSIGNED,
            title: dto.isTemporary
              ? 'Temporary asset assigned'
              : 'Asset assigned to you',
            message: `${assignment.asset.name} (${assignment.asset.assetCode}) was assigned${departmentId && !userId ? ' to your department' : ' to you'}${ticketPart}.`,
            assetId,
          },
          { skipEntityCheck: true, context: 'assets.assign' },
        );
      }
    }

    return assignment;
  }

  async returnAssignment(assignmentId: string, dto: ReturnAssignmentDto) {
    const assignment = await this.prisma.assetAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        asset: {
          select: { id: true, assetCode: true, category: true, status: true },
        },
        department: { select: { name: true } },
        classroom: { select: { name: true, location: true } },
      },
    });
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    if (assignment.returnedAt) {
      throw new BadRequestException(
        'This assignment has already been returned',
      );
    }

    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, assignment.asset.category);

    let returnTicket: { id: string; ticketNo: string } | null = null;
    if (dto.linkedTicketId?.trim()) {
      returnTicket = await this.prisma.ticket.findUnique({
        where: { id: dto.linkedTicketId.trim() },
        select: { id: true, ticketNo: true },
      });
      if (!returnTicket) {
        throw new BadRequestException('Linked Helpdesk ticket was not found');
      }
    }

    const stockDepartmentId = await this.stockDepartmentId(
      assignment.asset.category,
    );

    const returned = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.assetAssignment.updateMany({
        where: { id: assignmentId, returnedAt: null },
        data: {
          returnedAt: new Date(),
          returnTicketId: returnTicket?.id ?? null,
          notes: dto.notes?.trim() || assignment.notes,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException('This assignment has already been returned');
      }
      const updated = await tx.assetAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: assignmentSelect,
      });

      const stillActive = await tx.assetAssignment.findFirst({
        where: { assetId: assignment.assetId, returnedAt: null },
        select: {
          id: true,
          userId: true,
          departmentId: true,
          user: { select: { departmentId: true } },
        },
      });

      if (!stillActive) {
        await tx.asset.update({
          where: { id: assignment.assetId },
          data: {
            ...(assignment.asset.status !== AssetStatus.UNDER_REPAIR &&
            assignment.asset.status !== AssetStatus.RETIRED
              ? { status: AssetStatus.AVAILABLE }
              : {}),
            currentDepartmentId: stockDepartmentId,
            ...(dto.condition ? { condition: dto.condition } : {}),
          },
        });
      } else {
        await tx.asset.update({
          where: { id: assignment.assetId },
          data: {
            ...(assignment.asset.status !== AssetStatus.UNDER_REPAIR &&
            assignment.asset.status !== AssetStatus.RETIRED
              ? { status: AssetStatus.ASSIGNED }
              : {}),
            currentDepartmentId:
              stillActive.departmentId ??
              stillActive.user?.departmentId ??
              stockDepartmentId,
            ...(dto.condition ? { condition: dto.condition } : {}),
          },
        });
      }

      return updated;
    });

    const stockPoolLabel =
      assignment.asset.category === AssetCategory.IT
        ? 'Stock - DI'
        : 'Stock - Admin';
    const returnedFromLabel = assignment.department?.name
      ? ` from department ${assignment.department.name}`
      : assignment.classroom
        ? ` from room ${assignment.classroom.name} (${assignment.classroom.location})`
        : '';

    await this.recordMovement({
      assetId: assignment.assetId,
      type: AssetMovementType.RETURNED,
      description: returnTicket
        ? `Returned ${assignment.asset.assetCode}${returnedFromLabel} to ${stockPoolLabel} (${returnTicket.ticketNo})`
        : `Returned ${assignment.asset.assetCode}${returnedFromLabel} to ${stockPoolLabel}`,
      actorId: dto.actorUserId,
      metadata: {
        userId: assignment.userId,
        departmentId: assignment.departmentId,
        classroomId: assignment.classroomId,
        condition: dto.condition ?? null,
        assignmentId,
        isTemporary: assignment.isTemporary,
        linkedTicketId: returnTicket?.id ?? null,
        linkedTicketNo: returnTicket?.ticketNo ?? null,
      },
    });

    if (this.notifications) {
      const recipientId =
        assignment.userId ??
        (assignment.departmentId
          ? await findActiveDepartmentHodId(
              this.prisma,
              assignment.departmentId,
              dto.actorUserId,
            )
          : null);
      if (recipientId && recipientId !== dto.actorUserId) {
        const ticketPart = returnTicket ? ` (${returnTicket.ticketNo})` : '';
        await this.notifications.safeCreate(
          {
            userId: recipientId,
            type: NotificationType.ASSET_RETURN,
            title: 'Asset return recorded',
            message: `Return of ${assignment.asset.assetCode} was recorded${dto.condition ? ` (condition: ${dto.condition})` : ''}${ticketPart}.`,
            assetId: assignment.assetId,
          },
          { skipEntityCheck: true, context: 'assets.returnAssignment' },
        );
      }
    }

    return returned;
  }

  async findAssignments(query: FindAssignmentsQueryDto) {
    return this.prisma.assetAssignment.findMany({
      where: {
        ...(query.category ? { asset: { category: query.category } } : {}),
        ...(query.userId ? { userId: query.userId } : {}),
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.activeOnly ? { returnedAt: null } : {}),
      },
      select: assignmentSelect,
      orderBy: { assignedAt: 'desc' },
      take: 2500,
    });
  }

  async createRepair(assetId: string, dto: CreateRepairDto) {
    const asset = await this.requireAsset(assetId);
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, asset.category);
    if (asset.status === AssetStatus.RETIRED) {
      throw new BadRequestException(
        'Cannot record a repair on a retired asset',
      );
    }
    await this.assertTicket(dto.linkedTicketId);

    const status = dto.status ?? RepairStatus.PENDING;
    const startedAt = dto.startedAt
      ? new Date(dto.startedAt)
      : status === RepairStatus.IN_PROGRESS
        ? new Date()
        : null;

    const repair = await this.prisma.$transaction(async (tx) => {
      const created = await tx.repairRecord.create({
        data: {
          assetId,
          linkedTicketId: dto.linkedTicketId || null,
          reportedById: dto.actorUserId,
          faultDescription: dto.faultDescription.trim(),
          repairType: dto.repairType,
          supplier: dto.supplier?.trim() || null,
          status,
          partsReplaced: toJson(dto.partsReplaced),
          startedAt,
          notes: dto.notes?.trim() || null,
        },
        select: repairSelect,
      });

      await this.applyRepairAssetStatus(tx, assetId, status, dto.actorUserId);
      return created;
    });

    await this.recordMovement({
      assetId,
      type: AssetMovementType.REPAIR_OPENED,
      description: `Repair opened for ${asset.assetCode} (${status})`,
      actorId: dto.actorUserId,
      metadata: { repairId: repair.id, status },
    });

    const createdRepair = await this.prisma.repairRecord.findUniqueOrThrow({
      where: { id: repair.id },
      select: repairSelect,
    });

    if (this.notifications) {
      const activeAsg = await this.prisma.assetAssignment.findFirst({
        where: { assetId, returnedAt: null, userId: { not: null } },
        select: { userId: true },
      });
      if (activeAsg?.userId && activeAsg.userId !== dto.actorUserId) {
        await this.notifications.safeCreate(
          {
            userId: activeAsg.userId,
            type: NotificationType.ASSET_REPAIR_UPDATED,
            title: 'Asset repair opened',
            message: `Repair opened for your assigned asset ${asset.assetCode} (${status.replace(/_/g, ' ').toLowerCase()}).`,
            assetId,
          },
          { skipEntityCheck: true, context: 'assets.createRepair' },
        );
      }
    }

    return createdRepair;
  }

  async updateRepair(repairId: string, dto: UpdateRepairDto) {
    const repair = await this.prisma.repairRecord.findUnique({
      where: { id: repairId },
      include: {
        asset: { select: { id: true, assetCode: true, category: true } },
      },
    });
    if (!repair) {
      throw new NotFoundException('Repair record not found');
    }

    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, repair.asset.category);

    if (dto.linkedTicketId !== undefined) {
      await this.assertTicket(dto.linkedTicketId || undefined);
    }

    const nextStatus = dto.status ?? repair.status;
    if (dto.status && dto.status !== repair.status) {
      const allowedNext: Record<RepairStatus, RepairStatus[]> = {
        [RepairStatus.PENDING]: [
          RepairStatus.IN_PROGRESS,
          RepairStatus.COMPLETED,
          RepairStatus.CANNOT_REPAIR,
        ],
        [RepairStatus.IN_PROGRESS]: [
          RepairStatus.COMPLETED,
          RepairStatus.CANNOT_REPAIR,
        ],
        [RepairStatus.COMPLETED]: [],
        [RepairStatus.CANNOT_REPAIR]: [],
      };
      if (!allowedNext[repair.status].includes(dto.status)) {
        throw new BadRequestException(
          `Cannot transition repair from ${repair.status} to ${dto.status}`,
        );
      }
    }
    const applyingSeal = Boolean(dto.sealNumber?.trim());
    if (applyingSeal) {
      if (nextStatus !== RepairStatus.COMPLETED) {
        throw new BadRequestException(
          'SCOT warranty seals can only be applied when marking a repair Completed',
        );
      }
    }

    const startedAt = dto.startedAt
      ? new Date(dto.startedAt)
      : !repair.startedAt && nextStatus === RepairStatus.IN_PROGRESS
        ? new Date()
        : undefined;
    const completedAt = dto.completedAt
      ? new Date(dto.completedAt)
      : !repair.completedAt &&
          (nextStatus === RepairStatus.COMPLETED ||
            nextStatus === RepairStatus.CANNOT_REPAIR)
        ? new Date()
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.repairRecord.update({
        where: { id: repairId },
        data: {
          ...(dto.linkedTicketId !== undefined
            ? { linkedTicketId: dto.linkedTicketId || null }
            : {}),
          ...(dto.faultDescription !== undefined
            ? { faultDescription: dto.faultDescription.trim() }
            : {}),
          ...(dto.repairType ? { repairType: dto.repairType } : {}),
          ...(dto.supplier !== undefined
            ? { supplier: dto.supplier?.trim() || null }
            : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.partsReplaced !== undefined
            ? { partsReplaced: toJson(dto.partsReplaced) }
            : {}),
          ...(startedAt !== undefined ? { startedAt } : {}),
          ...(completedAt !== undefined ? { completedAt } : {}),
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
        },
      });

      if (dto.status && dto.status !== repair.status) {
        await this.applyRepairAssetStatus(
          tx,
          repair.assetId,
          dto.status,
          dto.actorUserId,
          repairId,
        );
      }

      if (applyingSeal) {
        await this.applyScotSeal(tx, {
          assetId: repair.assetId,
          sealNumber: dto.sealNumber!.trim(),
          appliedDate: dto.sealAppliedDate?.trim()
            ? dayStart(dto.sealAppliedDate.trim())
            : dayStart(new Date().toISOString().slice(0, 10)),
          validUntil: dto.sealValidUntil?.trim()
            ? dayStart(dto.sealValidUntil.trim())
            : null,
          notes: dto.sealNotes?.trim() || null,
          appliedById: dto.actorUserId,
          repairRecordId: repairId,
        });
      }
    });

    await this.recordMovement({
      assetId: repair.assetId,
      type: AssetMovementType.REPAIR_UPDATED,
      description: applyingSeal
        ? `Repair on ${repair.asset.assetCode} completed with SCOT seal ${dto.sealNumber!.trim()}`
        : `Repair on ${repair.asset.assetCode} updated (${nextStatus})`,
      actorId: dto.actorUserId,
      metadata: {
        repairId,
        from: repair.status,
        to: nextStatus,
        sealNumber: applyingSeal ? dto.sealNumber!.trim() : null,
      },
    });

    const updatedRepair = await this.prisma.repairRecord.findUniqueOrThrow({
      where: { id: repairId },
      select: repairSelect,
    });

    if (
      this.notifications &&
      (nextStatus === RepairStatus.COMPLETED ||
        nextStatus === RepairStatus.CANNOT_REPAIR ||
        nextStatus !== repair.status)
    ) {
      const activeAsg = await this.prisma.assetAssignment.findFirst({
        where: {
          assetId: repair.assetId,
          returnedAt: null,
          userId: { not: null },
        },
        select: { userId: true },
      });
      if (activeAsg?.userId && activeAsg.userId !== dto.actorUserId) {
        const label =
          nextStatus === RepairStatus.COMPLETED
            ? 'completed'
            : nextStatus === RepairStatus.CANNOT_REPAIR
              ? 'marked unrepairable'
              : nextStatus.replace(/_/g, ' ').toLowerCase();
        await this.notifications.safeCreate(
          {
            userId: activeAsg.userId,
            type: NotificationType.ASSET_REPAIR_UPDATED,
            title:
              nextStatus === RepairStatus.COMPLETED
                ? 'Asset repair completed'
                : 'Asset repair updated',
            message: `Repair for ${repair.asset.assetCode} is now ${label}${applyingSeal ? ` (SCOT seal ${dto.sealNumber!.trim()})` : ''}.`,
            assetId: repair.assetId,
          },
          { skipEntityCheck: true, context: 'assets.updateRepair' },
        );
      }
    }

    return updatedRepair;
  }

  async findBySealNumber(sealNumber: string) {
    const trimmed = sealNumber.trim();
    if (!trimmed) {
      throw new BadRequestException('Seal number is required');
    }
    const seal = await this.prisma.scotWarrantySeal.findUnique({
      where: { sealNumber: trimmed },
      select: {
        ...sealSelect,
        asset: { select: assetSelect },
      },
    });
    if (!seal) {
      throw new NotFoundException('No asset found for that SCOT seal number');
    }
    const [synced] = await this.withConsistentAssignmentStatuses([seal.asset]);
    return { seal, asset: synced };
  }

  /** Issue a SCOT warranty seal on an existing asset (no repair required). */
  async issueScotSeal(assetId: string, dto: IssueScotSealDto) {
    const asset = await this.requireAsset(assetId);
    await this.requireActor(dto.actorUserId);
    this.assertManager(dto.actorRole, asset.category);

    if (asset.status === AssetStatus.RETIRED) {
      throw new BadRequestException(
        'Cannot issue a SCOT seal on a retired asset',
      );
    }

    const sealNumber = dto.sealNumber.trim();
    const appliedDate = dayStart(dto.appliedDate.trim());
    const validUntil = dto.validUntil?.trim()
      ? dayStart(dto.validUntil.trim())
      : null;

    await this.prisma.$transaction(async (tx) => {
      await this.applyScotSeal(tx, {
        assetId: asset.id,
        sealNumber,
        appliedDate,
        validUntil,
        notes: dto.notes?.trim() || null,
        appliedById: dto.actorUserId,
        repairRecordId: null,
      });
    });

    await this.recordMovement({
      assetId: asset.id,
      type: AssetMovementType.UPDATED,
      description: `SCOT warranty seal ${sealNumber} issued on ${asset.assetCode}`,
      actorId: dto.actorUserId,
      metadata: {
        sealNumber,
        appliedDate: dto.appliedDate.trim(),
        validUntil: dto.validUntil?.trim() || null,
      },
    });

    return this.findOne(asset.id);
  }

  async findRepairs(query: FindRepairsQueryDto) {
    return this.prisma.repairRecord.findMany({
      where: {
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.repairType ? { repairType: query.repairType } : {}),
      },
      select: repairSelect,
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
  }

  async history(assetId: string) {
    const asset = await this.requireAsset(assetId);
    const movements = await this.prisma.assetMovement.findMany({
      where: { assetId },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    if (!this.scotAssetsDb?.isConfigured()) {
      return movements;
    }

    // Skip cross-DB history query when AssetFlow history is already synced into asset_movements.
    const alreadySyncedFromScotAssets = movements.some((m) => {
      const meta = m.metadata as Record<string, unknown> | null;
      return meta?.source === 'scot-assets';
    });
    if (alreadySyncedFromScotAssets) {
      return movements;
    }

    const legacyRows = await this.scotAssetsDb.findHistoryByAssetCode(
      asset.assetCode,
    );
    if (legacyRows.length === 0) return movements;

    const importedIds = new Set(
      movements
        .map((m) => {
          const meta = m.metadata as Record<string, unknown> | null;
          return typeof meta?.scotAssetsHistoryId === 'string'
            ? meta.scotAssetsHistoryId
            : null;
        })
        .filter((id): id is string => Boolean(id)),
    );

    const extra = legacyRows
      .filter((row) => !importedIds.has(row.id))
      .map((row) => {
        const lower = row.eventType.toLowerCase();
        const type =
          lower === 'assigned'
            ? AssetMovementType.ASSIGNED
            : lower === 'returned' || lower === 'cleared'
              ? AssetMovementType.RETURNED
              : AssetMovementType.UPDATED;
        const parts = [
          `[AssetFlow] ${row.eventType}`,
          row.employeeName ? `— ${row.employeeName}` : null,
          row.department ? `(${row.department})` : null,
          row.note ? `: ${row.note}` : null,
        ].filter(Boolean);
        return {
          id: `scot-assets-hist_${row.id}`,
          assetId,
          type,
          description: parts.join(' '),
          actorId: null,
          metadata: {
            source: 'scot-assets',
            scotAssetsHistoryId: row.id,
            eventType: row.eventType,
            employeeName: row.employeeName,
            department: row.department,
          },
          createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
        };
      });

    return [...movements, ...extra].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async movements(query: FindMovementsQueryDto) {
    return this.prisma.assetMovement.findMany({
      where: {
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.userId
          ? {
              OR: [
                { actorId: query.userId },
                {
                  metadata: {
                    path: ['userId'],
                    equals: query.userId,
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        asset: {
          select: { id: true, assetCode: true, name: true, category: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  private async mergeScotAssetsForEmployee<
    T extends { assetCode: string; category: AssetCategory },
  >(rows: T[], query: FindAssetsQueryDto): Promise<T[]> {
    if (!query.userId || !this.scotAssetsDb) return rows;

    const user = await this.prisma.user.findUnique({
      where: { id: query.userId },
      select: staffSelect,
    });
    if (!user) return rows;

    const ext = await this.scotAssetsDb.findAssignedAssetsForEmployee({
      email: user.email,
      employeeId: user.employeeId,
    });
    if (!ext.available || ext.rows.length === 0) return rows;

    const existingCodes = new Set(
      rows.map((row) => row.assetCode.trim().toUpperCase()),
    );

    // Exclude any assetCode already tracked in scot-database (whether returned to
    // Stock - DI, reassigned to another person/room/department, or retired) so
    // legacy scot-assets rows never resurrect onto an employee's profile after return.
    const candidateCodes = [
      ...new Set(
        ext.rows.flatMap((item) => {
          const raw = item.assetCode.trim();
          return raw ? [raw, raw.toUpperCase()] : [];
        }),
      ),
    ];
    if (candidateCodes.length > 0) {
      const tracked = await this.prisma.asset.findMany({
        where: { assetCode: { in: candidateCodes } },
        select: { assetCode: true },
      });
      for (const row of tracked) {
        existingCodes.add(row.assetCode.trim().toUpperCase());
      }
    }

    const search = query.search?.trim().toLowerCase();

    const extras = ext.rows
      .filter((item) => !existingCodes.has(item.assetCode.toUpperCase()))
      .filter((item) => !query.category || item.category === query.category)
      .filter((item) => !query.status || item.status === query.status)
      .filter(
        (item) =>
          !query.managedBy ||
          (item.category === 'IT' ? 'DI' : 'ADMIN') === query.managedBy,
      )
      .filter(
        (item) =>
          !query.type ||
          item.type.toLowerCase() === query.type.trim().toLowerCase(),
      )
      .filter((item) => {
        if (!search) return true;
        return [
          item.assetCode,
          item.name,
          item.serialNumber,
          item.brand,
          item.model,
          item.type,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search);
      })
      .map((item) => this.mapScotAssetRow(item, user));

    if (extras.length === 0) return rows;
    return [...rows, ...(extras as unknown as T[])].sort((a, b) => {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.assetCode.localeCompare(b.assetCode);
    });
  }

  private mapScotAssetRow(
    item: ScotAssetsEmployeeAssetRow,
    user: {
      id: string;
      fullName: string;
      firstName: string | null;
      lastName: string | null;
      employeeId: string | null;
      email: string;
      role: Role;
      department: { id: string; name: string; code: string | null } | null;
    },
  ) {
    const category =
      item.category === 'NON_IT' ? AssetCategory.NON_IT : AssetCategory.IT;
    const managedBy =
      category === AssetCategory.IT ? AssetManagedBy.DI : AssetManagedBy.ADMIN;
    const timestamp = item.updatedAt ? new Date(item.updatedAt) : new Date();
    const syntheticId = `scot-assets_${item.id}`;
    const specs = {
      ...(item.specifications ?? {}),
      ...(item.location ? { location: item.location } : {}),
    };

    return {
      id: syntheticId,
      assetCode: item.assetCode,
      name: item.name,
      category,
      type: item.type,
      brand: item.brand,
      model: item.model,
      serialNumber: item.serialNumber,
      specifications: Object.keys(specs).length > 0 ? specs : null,
      condition: item.condition,
      status: item.status,
      purchaseDate: timestamp,
      notes: item.details || 'Synced from AssetFlow (scot-assets)',
      deletionReason: null,
      managedBy,
      currentDepartmentId: user.department?.id ?? null,
      currentDepartment: user.department ?? null,
      hasManufacturerWarranty: false,
      warrantyStartDate: null,
      warrantyEndDate: null,
      warrantyVendor: null,
      warrantyNotes: null,
      invoiceNumber: null,
      invoiceVendor: null,
      invoicePhysicalLocation: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      assignments: [
        {
          id: `scot-assets-asg_${item.id}`,
          assetId: syntheticId,
          userId: user.id,
          departmentId: null,
          classroomId: null,
          assignedAt: timestamp,
          returnedAt: null,
          isTemporary: false,
          assignedById: user.id,
          repairRecordId: null,
          notes: 'Assigned in AssetFlow (scot-assets)',
          createdAt: timestamp,
          user,
          department: null,
          classroom: null,
          assignedBy: user,
          asset: {
            id: syntheticId,
            assetCode: item.assetCode,
            name: item.name,
            category,
            status: item.status,
            managedBy,
          },
        },
      ],
      scotSeals: [],
      _count: { assignments: 1, repairs: 0 },
    };
  }

  private async applyRepairAssetStatus(
    tx: Prisma.TransactionClient,
    assetId: string,
    status: RepairStatus,
    actorId: string,
    repairId?: string,
  ) {
    if (status === RepairStatus.IN_PROGRESS) {
      await tx.asset.update({
        where: { id: assetId },
        data: { status: AssetStatus.UNDER_REPAIR },
      });
      await tx.assetMovement.create({
        data: {
          assetId,
          type: AssetMovementType.STATUS_CHANGED,
          description: 'Asset moved to UNDER_REPAIR',
          actorId,
          metadata: { status: AssetStatus.UNDER_REPAIR },
        },
      });
      return;
    }

    if (
      status !== RepairStatus.COMPLETED &&
      status !== RepairStatus.CANNOT_REPAIR &&
      status !== RepairStatus.PENDING
    ) {
      return;
    }

    const asset = await tx.asset.findUnique({
      where: { id: assetId },
      select: { category: true, status: true },
    });
    const stockDepartmentId = asset
      ? await this.stockDepartmentId(asset.category, tx)
      : null;

    if (
      repairId &&
      (status === RepairStatus.COMPLETED ||
        status === RepairStatus.CANNOT_REPAIR)
    ) {
      const tempLoans = await tx.assetAssignment.findMany({
        where: {
          repairRecordId: repairId,
          isTemporary: true,
          returnedAt: null,
        },
        include: {
          asset: {
            select: {
              id: true,
              assetCode: true,
              category: true,
              status: true,
            },
          },
        },
      });
      if (tempLoans.length > 0) {
        const now = new Date();
        await tx.assetAssignment.updateMany({
          where: { id: { in: tempLoans.map((l) => l.id) } },
          data: { returnedAt: now },
        });
        const loanAssetIds = [...new Set(tempLoans.map((l) => l.assetId))];
        const [otherActiveRows, itStockDeptId, nonItStockDeptId] =
          await Promise.all([
            tx.assetAssignment.findMany({
              where: { assetId: { in: loanAssetIds }, returnedAt: null },
              select: { assetId: true },
            }),
            tempLoans.some((l) => l.asset.category === AssetCategory.IT)
              ? this.stockDepartmentId(AssetCategory.IT, tx)
              : Promise.resolve(null),
            tempLoans.some((l) => l.asset.category === AssetCategory.NON_IT)
              ? this.stockDepartmentId(AssetCategory.NON_IT, tx)
              : Promise.resolve(null),
          ]);
        const stillAssignedIds = new Set(
          otherActiveRows.map((row) => row.assetId),
        );
        const freedItIds: string[] = [];
        const freedNonItIds: string[] = [];
        for (const loan of tempLoans) {
          if (
            !stillAssignedIds.has(loan.assetId) &&
            loan.asset.status !== AssetStatus.RETIRED &&
            loan.asset.status !== AssetStatus.UNDER_REPAIR
          ) {
            if (loan.asset.category === AssetCategory.IT) {
              freedItIds.push(loan.assetId);
            } else {
              freedNonItIds.push(loan.assetId);
            }
          }
        }
        if (freedItIds.length > 0) {
          await tx.asset.updateMany({
            where: { id: { in: [...new Set(freedItIds)] } },
            data: {
              status: AssetStatus.AVAILABLE,
              ...(itStockDeptId ? { currentDepartmentId: itStockDeptId } : {}),
            },
          });
        }
        if (freedNonItIds.length > 0) {
          await tx.asset.updateMany({
            where: { id: { in: [...new Set(freedNonItIds)] } },
            data: {
              status: AssetStatus.AVAILABLE,
              ...(nonItStockDeptId
                ? { currentDepartmentId: nonItStockDeptId }
                : {}),
            },
          });
        }
        await tx.assetMovement.createMany({
          data: tempLoans.map((loan) => ({
            assetId: loan.assetId,
            type: AssetMovementType.RETURNED,
            description: `Temporary replacement ${loan.asset.assetCode} auto-returned after repair update`,
            actorId,
            metadata: {
              userId: loan.userId,
              assignmentId: loan.id,
              repairRecordId: repairId,
            },
          })),
        });
      }
    }

    if (
      status === RepairStatus.PENDING &&
      asset?.status !== AssetStatus.UNDER_REPAIR
    ) {
      return;
    }

    const [active, activeHold] = await Promise.all([
      tx.assetAssignment.findFirst({
        where: { assetId, returnedAt: null },
        select: {
          id: true,
          userId: true,
          departmentId: true,
          user: { select: { departmentId: true } },
        },
      }),
      tx.onboardingAssetHold.findFirst({
        where: { assetId, releasedAt: null, convertedAt: null },
        select: { id: true },
      }),
    ]);

    const nextStatus =
      active || activeHold ? AssetStatus.ASSIGNED : AssetStatus.AVAILABLE;
    await tx.asset.update({
      where: { id: assetId },
      data: {
        status: nextStatus,
        currentDepartmentId: active
          ? (active.departmentId ??
            active.user?.departmentId ??
            stockDepartmentId)
          : stockDepartmentId,
      },
    });
    await tx.assetMovement.create({
      data: {
        assetId,
        type: AssetMovementType.STATUS_CHANGED,
        description: `Repair ${status.toLowerCase().replace('_', ' ')}; asset set to ${nextStatus}`,
        actorId,
        metadata: { status: nextStatus, repairStatus: status },
      },
    });
  }

  private async recordMovement(data: {
    assetId: string;
    type: AssetMovementType;
    description: string;
    actorId?: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    await this.prisma.assetMovement.create({
      data: {
        assetId: data.assetId,
        type: data.type,
        description: data.description,
        actorId: data.actorId,
        metadata: data.metadata,
      },
    });
  }

  private typeResponse(
    row: {
      id: string;
      name: string;
      shortCode: string;
      isActive: boolean;
      category: AssetCategory;
    },
    assetCount: number,
  ) {
    return {
      id: row.id,
      category: row.category,
      name: row.name,
      shortCode: row.shortCode,
      source: 'custom' as const,
      isActive: row.isActive,
      assetCount,
      canDelete: assetCount === 0,
    };
  }

  private async countAssetsForType(category: AssetCategory, typeName: string) {
    return this.prisma.asset.count({
      where: {
        category,
        type: { equals: typeName, mode: 'insensitive' },
      },
    });
  }

  private async requireCustomType(id: string) {
    const row = await this.prisma.assetCustomType.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Custom asset type not found');
    }
    return row;
  }

  private async syncOrphanCustomTypes(category: AssetCategory) {
    const [assetTypes, customs] = await Promise.all([
      this.prisma.asset.findMany({
        where: { category },
        distinct: ['type'],
        select: { type: true },
      }),
      this.prisma.assetCustomType.findMany({
        where: { category },
        select: { name: true, shortCode: true },
      }),
    ]);

    const known = new Set(customs.map((row) => row.name.trim().toLowerCase()));
    const missing = [
      ...new Set(
        assetTypes
          .map((row) => row.type.trim())
          .filter(
            (name) =>
              name &&
              !isBuiltinType(category, name) &&
              !known.has(name.toLowerCase()),
          ),
      ),
    ];
    if (missing.length === 0) return;

    const taken = shortCodesInUse(category, customs);
    await this.prisma.assetCustomType.createMany({
      data: missing.map((name) => ({
        category,
        name,
        shortCode: claimShortCode(taken, deriveShortCode(name)),
        isActive: true,
      })),
      skipDuplicates: true,
    });
  }

  private async resolveShortCode(category: AssetCategory, typeName: string) {
    const exactBuiltin = builtinTypesFor(category).find(
      (name) => name.toLowerCase() === typeName.trim().toLowerCase(),
    );
    if (exactBuiltin) {
      return builtinShortCode(category, exactBuiltin);
    }

    const existing = await this.prisma.assetCustomType.findFirst({
      where: {
        category,
        name: { equals: typeName.trim(), mode: 'insensitive' },
      },
      select: { shortCode: true },
    });
    if (existing) return existing.shortCode;

    return this.allocateShortCode(category, deriveShortCode(typeName));
  }

  private async allocateShortCode(category: AssetCategory, preferred: string) {
    const customs = await this.prisma.assetCustomType.findMany({
      where: { category },
      select: { shortCode: true },
    });
    return claimShortCode(shortCodesInUse(category, customs), preferred);
  }

  private async persistCustomType(category: AssetCategory, typeName: string) {
    const name = typeName.trim();
    if (!name || isBuiltinType(category, name)) return;

    const existing = await this.prisma.assetCustomType.findFirst({
      where: { category, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) return;

    const shortCode = await this.allocateShortCode(
      category,
      deriveShortCode(name),
    );
    try {
      await this.prisma.assetCustomType.create({
        data: { category, name, shortCode, isActive: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }
  }

  private assertManager(role: Role, category: AssetCategory) {
    const expected =
      category === AssetCategory.IT ? Role.DI : Role.ADMIN_LOGISTICS;
    if (role !== expected) {
      throw new ForbiddenException(
        category === AssetCategory.IT
          ? 'Only DI can manage IT assets'
          : 'Only Admin & Logistics can manage non-IT assets',
      );
    }
  }

  private async requireAsset(id: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      select: {
        id: true,
        assetCode: true,
        category: true,
        status: true,
        managedBy: true,
        hasManufacturerWarranty: true,
        warrantyStartDate: true,
        warrantyEndDate: true,
        warrantyVendor: true,
        warrantyNotes: true,
        invoiceNumber: true,
        invoiceVendor: true,
        invoicePhysicalLocation: true,
      },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }
    return asset;
  }

  private async applyScotSeal(
    tx: Prisma.TransactionClient,
    input: {
      assetId: string;
      sealNumber: string;
      appliedDate: Date;
      validUntil: Date | null;
      notes: string | null;
      appliedById: string;
      repairRecordId?: string | null;
    },
  ) {
    const duplicate = await tx.scotWarrantySeal.findUnique({
      where: { sealNumber: input.sealNumber },
      select: { id: true, assetId: true },
    });
    if (duplicate) {
      throw new ConflictException('SCOT seal number already exists');
    }
    if (input.validUntil && input.validUntil < input.appliedDate) {
      throw new BadRequestException(
        'Seal valid-until must be on or after applied date',
      );
    }

    await tx.scotWarrantySeal.updateMany({
      where: { assetId: input.assetId, isActive: true },
      data: { isActive: false },
    });

    await tx.scotWarrantySeal.create({
      data: {
        assetId: input.assetId,
        sealNumber: input.sealNumber,
        appliedDate: input.appliedDate,
        validUntil: input.validUntil,
        notes: input.notes,
        isActive: true,
        appliedById: input.appliedById,
        repairRecordId: input.repairRecordId ?? null,
      },
    });
  }

  /** First-ever assign → Excellent; previously assigned → Good. */
  private async defaultAssignCondition(
    assetId: string,
  ): Promise<AssetCondition> {
    const prior = await this.prisma.assetAssignment.count({
      where: { assetId },
    });
    return prior === 0 ? AssetCondition.EXCELLENT : AssetCondition.GOOD;
  }

  /**
   * AVAILABLE/ASSIGNED must match active assignments.
   * UNDER_REPAIR and RETIRED are left unchanged.
   * Heals stale rows (e.g. seed overwrite) and returns corrected payloads.
   */
  private async withConsistentAssignmentStatuses<
    T extends { id: string; status: AssetStatus; assignments: unknown[] },
  >(assets: T[]): Promise<T[]> {
    if (assets.length === 0) return assets;
    const heldRows = await this.prisma.onboardingAssetHold.findMany({
      where: {
        assetId: { in: assets.map((asset) => asset.id) },
        releasedAt: null,
        convertedAt: null,
      },
      select: { assetId: true },
    });
    const heldIds = new Set(heldRows.map((row) => row.assetId));

    const assignedIds: string[] = [];
    const availableIds: string[] = [];
    const synced = assets.map((asset) => {
      if (
        asset.status === AssetStatus.UNDER_REPAIR ||
        asset.status === AssetStatus.RETIRED
      ) {
        return asset;
      }
      const hasActiveAssignment =
        asset.assignments.length > 0 || heldIds.has(asset.id);
      const expected = hasActiveAssignment
        ? AssetStatus.ASSIGNED
        : AssetStatus.AVAILABLE;
      if (asset.status === expected) return asset;
      if (expected === AssetStatus.ASSIGNED) assignedIds.push(asset.id);
      else availableIds.push(asset.id);
      return { ...asset, status: expected };
    });
    await Promise.all([
      assignedIds.length
        ? this.prisma.asset.updateMany({
            where: { id: { in: assignedIds } },
            data: { status: AssetStatus.ASSIGNED },
          })
        : Promise.resolve(),
      availableIds.length
        ? this.prisma.asset.updateMany({
            where: { id: { in: availableIds } },
            data: { status: AssetStatus.AVAILABLE },
          })
        : Promise.resolve(),
    ]);
    return synced;
  }

  private async requireActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireDepartment(departmentId: string) {
    const department = await this.prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, name: true, isActive: true },
    });
    if (!department) {
      throw new BadRequestException('Department not found');
    }
    if (!department.isActive) {
      throw new BadRequestException('That department is inactive');
    }
    return department;
  }

  private async requireClassroom(classroomId: string) {
    const classroom = await this.prisma.classroom.findUnique({
      where: { id: classroomId },
      select: { id: true, name: true, location: true, isActive: true },
    });
    if (!classroom) {
      throw new BadRequestException('Room not found');
    }
    if (!classroom.isActive) {
      throw new BadRequestException('That room is inactive');
    }
    return classroom;
  }

  private async requireUserWithDepartment(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        departmentId: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    if (INACTIVE_EMPLOYMENT_STATUSES.includes(user.status)) {
      throw new BadRequestException(
        'Cannot assign assets to an exited or inactive staff member',
      );
    }
    if (!user.departmentId) {
      throw new BadRequestException(
        'That staff member has no department — set a department on their profile first',
      );
    }
    return user as { id: string; departmentId: string; fullName: string };
  }

  /** Stock holding department: Digital Infrastructure for IT, Admin & Logistics for Non-IT. */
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

  private async activeAssignment(assetId: string) {
    return this.prisma.assetAssignment.findFirst({
      where: { assetId, returnedAt: null },
      select: { id: true },
    });
  }

  private async assertTicket(ticketId?: string) {
    if (!ticketId) return;
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, status: true },
    });
    if (!ticket) {
      throw new BadRequestException('Linked ticket was not found');
    }
    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException(
        'Cannot link a new repair to a closed ticket',
      );
    }
  }
}

function managedByFor(category: AssetCategory): AssetManagedBy {
  return category === AssetCategory.IT
    ? AssetManagedBy.DI
    : AssetManagedBy.ADMIN;
}

function warrantyInvoiceCreateData(dto: CreateAssetDto) {
  const has = Boolean(dto.hasManufacturerWarranty);
  return {
    hasManufacturerWarranty: has,
    warrantyStartDate:
      has && dto.warrantyStartDate ? dayStart(dto.warrantyStartDate) : null,
    warrantyEndDate:
      has && dto.warrantyEndDate ? dayStart(dto.warrantyEndDate) : null,
    warrantyVendor: has ? dto.warrantyVendor?.trim() || null : null,
    warrantyNotes: has ? dto.warrantyNotes?.trim() || null : null,
    invoiceNumber: dto.invoiceNumber?.trim() || null,
    invoiceVendor: dto.invoiceVendor?.trim() || null,
    invoicePhysicalLocation: dto.invoicePhysicalLocation?.trim() || null,
  };
}

function warrantyInvoiceUpdateData(
  dto: UpdateAssetDto,
  existing: {
    hasManufacturerWarranty: boolean;
    warrantyEndDate: Date | null;
  },
) {
  const data: Prisma.AssetUpdateInput = {};
  const touchingWarranty =
    dto.hasManufacturerWarranty !== undefined ||
    dto.warrantyStartDate !== undefined ||
    dto.warrantyEndDate !== undefined ||
    dto.warrantyVendor !== undefined ||
    dto.warrantyNotes !== undefined;

  if (touchingWarranty) {
    const has =
      dto.hasManufacturerWarranty !== undefined
        ? Boolean(dto.hasManufacturerWarranty)
        : existing.hasManufacturerWarranty;

    data.hasManufacturerWarranty = has;
    if (!has) {
      data.warrantyStartDate = null;
      data.warrantyEndDate = null;
      data.warrantyVendor = null;
      data.warrantyNotes = null;
      data.warrantyExpiryNotifiedAt = null;
    } else {
      if (dto.warrantyStartDate !== undefined) {
        data.warrantyStartDate = dto.warrantyStartDate
          ? dayStart(dto.warrantyStartDate)
          : null;
      }
      if (dto.warrantyEndDate !== undefined) {
        data.warrantyEndDate = dto.warrantyEndDate
          ? dayStart(dto.warrantyEndDate)
          : null;
        const nextEnd = dto.warrantyEndDate
          ? dayStart(dto.warrantyEndDate).toISOString().slice(0, 10)
          : null;
        const prevEnd = existing.warrantyEndDate
          ? existing.warrantyEndDate.toISOString().slice(0, 10)
          : null;
        if (nextEnd !== prevEnd) {
          data.warrantyExpiryNotifiedAt = null;
        }
      }
      if (dto.warrantyVendor !== undefined) {
        data.warrantyVendor = dto.warrantyVendor?.trim() || null;
      }
      if (dto.warrantyNotes !== undefined) {
        data.warrantyNotes = dto.warrantyNotes?.trim() || null;
      }
    }
  }

  if (dto.invoiceNumber !== undefined) {
    data.invoiceNumber = dto.invoiceNumber?.trim() || null;
  }
  if (dto.invoiceVendor !== undefined) {
    data.invoiceVendor = dto.invoiceVendor?.trim() || null;
  }
  if (dto.invoicePhysicalLocation !== undefined) {
    data.invoicePhysicalLocation = dto.invoicePhysicalLocation?.trim() || null;
  }

  return data;
}

function dayStart(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

function toJson(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) {
    return Prisma.JsonNull;
  }
  return value;
}

function uniqueOrThrow(error: unknown, message: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException(message);
  }
  throw error;
}
