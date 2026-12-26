import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  EmploymentStatus,
  NotificationType,
  PolicyStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { formatPersonName } from '../common/person-name';
import {
  assertUpload,
  fileExtension,
  parseDataUrl,
} from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { ApprovePolicyDto } from './dto/approve-policy.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { CreatePolicyTypeDto } from './dto/create-policy-type.dto';
import { FindPoliciesQueryDto } from './dto/find-policies-query.dto';
import { RejectPolicyDto } from './dto/reject-policy.dto';

const ACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.PERMANENT,
  EmploymentStatus.PROBATION,
  EmploymentStatus.CONTRACT,
  EmploymentStatus.INTERN,
  EmploymentStatus.TRAINEE,
  EmploymentStatus.ACTIVE,
  EmploymentStatus.ON_LEAVE,
];

const policySelect = {
  id: true,
  typeId: true,
  title: true,
  description: true,
  version: true,
  status: true,
  fileUrl: true,
  fileName: true,
  uploadedById: true,
  reviewedById: true,
  rejectionReason: true,
  approvedAt: true,
  rejectedAt: true,
  createdAt: true,
  updatedAt: true,
  type: {
    select: { id: true, name: true, isActive: true },
  },
  uploadedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeId: true,
      role: true,
    },
  },
  reviewedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeId: true,
      role: true,
    },
  },
} satisfies Prisma.PolicyDocumentSelect;

const policyListSelect = {
  id: true,
  typeId: true,
  title: true,
  description: true,
  version: true,
  status: true,
  fileName: true,
  uploadedById: true,
  reviewedById: true,
  rejectionReason: true,
  approvedAt: true,
  rejectedAt: true,
  createdAt: true,
  updatedAt: true,
  type: policySelect.type,
  uploadedBy: policySelect.uploadedBy,
  reviewedBy: policySelect.reviewedBy,
} satisfies Prisma.PolicyDocumentSelect;

const DEFAULT_POLICY_TYPES = ['HR Policy', 'Leave Policy'] as const;

@Injectable()
export class PoliciesService implements OnModuleInit {
  private readonly logger = new Logger(PoliciesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  async onModuleInit() {
    try {
      await this.ensureDefaultTypes();
    } catch (error) {
      this.logger.warn(
        `Failed to ensure default policy types on startup: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async ensureDefaultTypes() {
    for (const name of DEFAULT_POLICY_TYPES) {
      await this.prisma.policyType.upsert({
        where: { name },
        update: { isActive: true },
        create: { name, isActive: true },
      });
    }
    const legacyAttendance = await this.prisma.policyType.findUnique({
      where: { name: 'Attendance' },
      select: { id: true, _count: { select: { policies: true } } },
    });
    if (legacyAttendance && legacyAttendance._count.policies === 0) {
      await this.prisma.policyType.delete({
        where: { id: legacyAttendance.id },
      });
    }
  }

  async listTypes() {
    return this.prisma.policyType.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        isActive: true,
        createdAt: true,
        _count: { select: { policies: true } },
      },
    });
  }

  async createType(dto: CreatePolicyTypeDto) {
    this.assertHr(dto.actorRole);
    await this.assertActor(dto.actorUserId, Role.HR);

    const name = dto.name.trim();
    const existing = await this.prisma.policyType.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.policyType.update({
          where: { id: existing.id },
          data: { isActive: true, name },
        });
      }
      throw new ConflictException(`Policy type "${name}" already exists`);
    }

    return this.prisma.policyType.create({
      data: { name },
    });
  }

  async findAll(query: FindPoliciesQueryDto) {
    await this.assertActor(query.actorUserId, query.actorRole);
    const canSeeAll = this.canSeeAllPolicyStatuses(query.actorRole);

    const where: Prisma.PolicyDocumentWhereInput = {};
    if (!canSeeAll) {
      where.status = PolicyStatus.APPROVED;
    } else if (query.status) {
      where.status = query.status;
    }
    if (query.typeId) where.typeId = query.typeId;

    if (query.page !== undefined || query.limit !== undefined) {
      const page = Math.max(1, query.page ?? 1);
      const limit = Math.min(100, Math.max(1, query.limit ?? 20));
      const [total, items] = await Promise.all([
        this.prisma.policyDocument.count({ where }),
        this.prisma.policyDocument.findMany({
          where,
          select: policyListSelect,
          orderBy: [{ type: { name: 'asc' } }, { version: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      return {
        items,
        total,
        page,
        limit,
        pageCount: Math.max(1, Math.ceil(total / limit)),
      };
    }

    return this.prisma.policyDocument.findMany({
      where,
      select: policyListSelect,
      orderBy: [{ type: { name: 'asc' } }, { version: 'desc' }],
      take: 500,
    });
  }

  async findPending(actorUserId: string, actorRole: Role) {
    this.assertCoo(actorRole);
    await this.assertActor(actorUserId, Role.COO);

    return this.prisma.policyDocument.findMany({
      where: { status: PolicyStatus.PENDING },
      select: policyListSelect,
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    await this.assertActor(actorUserId, actorRole);
    const policy = await this.prisma.policyDocument.findUnique({
      where: { id },
      select: policySelect,
    });
    if (!policy) throw new NotFoundException('Policy not found');
    this.assertCanView(policy.status, actorRole);
    return policy;
  }

  async findVersions(typeId: string, actorUserId: string, actorRole: Role) {
    await this.assertActor(actorUserId, actorRole);
    const type = await this.prisma.policyType.findUnique({
      where: { id: typeId },
      select: { id: true, name: true, isActive: true },
    });
    if (!type) throw new NotFoundException('Policy type not found');

    const canSeeAll = this.canSeeAllPolicyStatuses(actorRole);
    const versions = await this.prisma.policyDocument.findMany({
      where: {
        typeId,
        ...(canSeeAll ? {} : { status: PolicyStatus.APPROVED }),
      },
      select: policyListSelect,
      orderBy: { version: 'desc' },
    });

    const currentApproved = versions.find(
      (v) => v.status === PolicyStatus.APPROVED,
    );

    return {
      type,
      currentVersionId: currentApproved?.id ?? null,
      versions,
    };
  }

  async create(dto: CreatePolicyDto) {
    this.assertHr(dto.actorRole);
    const uploader = await this.assertActor(dto.actorUserId, Role.HR);
    this.assertPdf(dto.fileUrl, dto.fileName);

    const limits = await this.settings.getUploadLimits();
    await assertUpload({
      kind: 'document',
      fileName: dto.fileName,
      dataUrl: dto.fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    const type = await this.resolveType(dto.typeId, dto.typeName);

    const latest = await this.prisma.policyDocument.findFirst({
      where: { typeId: type.id },
      orderBy: { version: 'desc' },
      select: { version: true, status: true },
    });
    const version = (latest?.version ?? 0) + 1;
    const hasApproved = await this.prisma.policyDocument.findFirst({
      where: { typeId: type.id, status: PolicyStatus.APPROVED },
      select: { id: true },
    });

    const policy = await this.prisma.policyDocument.create({
      data: {
        typeId: type.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        version,
        status: PolicyStatus.PENDING,
        fileUrl: dto.fileUrl,
        fileName: dto.fileName.trim(),
        uploadedById: uploader.id,
      },
      select: policySelect,
    });

    const coos = await this.prisma.user.findMany({
      where: { role: Role.COO, status: { in: ACTIVE_STATUSES } },
      select: { id: true },
    });

    const amendmentLabel =
      hasApproved || version > 1
        ? ` (amendment v${version})`
        : ` (v${version})`;

    await this.notifications.createMany(
      coos.map((coo) => ({
        userId: coo.id,
        type: NotificationType.POLICY_UPLOADED,
        title: 'Policy awaiting approval',
        message: `${formatPersonName(uploader)} uploaded "${policy.title}" (${type.name})${amendmentLabel}.`,
        policyDocumentId: policy.id,
      })),
    );

    return policy;
  }

  async approve(id: string, dto: ApprovePolicyDto) {
    this.assertCoo(dto.actorRole);
    const coo = await this.assertActor(dto.actorUserId, Role.COO);
    const policy = await this.prisma.policyDocument.findUnique({
      where: { id },
      select: { ...policySelect, uploadedById: true },
    });
    if (!policy) throw new NotFoundException('Policy not found');
    if (policy.status !== PolicyStatus.PENDING) {
      throw new BadRequestException('Only pending policies can be approved');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.policyDocument.updateMany({
        where: { id, status: PolicyStatus.PENDING },
        data: {
          status: PolicyStatus.APPROVED,
          approvedAt: new Date(),
          rejectedAt: null,
          rejectionReason: null,
          reviewedById: coo.id,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Only pending policies can be approved');
      }
      return tx.policyDocument.findUniqueOrThrow({
        where: { id },
        select: policySelect,
      });
    });

    await this.notifications.safeCreate(
      {
        userId: policy.uploadedById,
        type: NotificationType.POLICY_APPROVED,
        title: 'Policy approved',
        message: `"${policy.title}" (v${policy.version}) was approved by ${formatPersonName(coo)}.`,
        policyDocumentId: policy.id,
      },
      { skipEntityCheck: true, context: 'policies.approve' },
    );

    const recipients = await this.prisma.user.findMany({
      where: {
        status: { in: ACTIVE_STATUSES },
        id: { notIn: [coo.id, policy.uploadedById] },
      },
      select: { id: true },
    });

    if (recipients.length > 0) {
      await this.notifications.safeCreateMany(
        recipients.map((recipient) => ({
          userId: recipient.id,
          type: NotificationType.POLICY_APPROVED,
          title: 'New policy released',
          message: `A new policy "${policy.title}" (v${policy.version}) has been released. Please review it in Policies.`,
          policyDocumentId: policy.id,
        })),
        { skipEntityCheck: true, context: 'policies.releaseBroadcast' },
      );
    }

    return updated;
  }

  async reject(id: string, dto: RejectPolicyDto) {
    this.assertCoo(dto.actorRole);
    const coo = await this.assertActor(dto.actorUserId, Role.COO);
    const policy = await this.prisma.policyDocument.findUnique({
      where: { id },
      select: { ...policySelect, uploadedById: true },
    });
    if (!policy) throw new NotFoundException('Policy not found');
    if (policy.status !== PolicyStatus.PENDING) {
      throw new BadRequestException('Only pending policies can be rejected');
    }

    const reason = dto.reason.trim();
    const updated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.policyDocument.updateMany({
        where: { id, status: PolicyStatus.PENDING },
        data: {
          status: PolicyStatus.REJECTED,
          rejectedAt: new Date(),
          approvedAt: null,
          rejectionReason: reason,
          reviewedById: coo.id,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Only pending policies can be rejected');
      }
      return tx.policyDocument.findUniqueOrThrow({
        where: { id },
        select: policySelect,
      });
    });

    await this.notifications.safeCreate(
      {
        userId: policy.uploadedById,
        type: NotificationType.POLICY_REJECTED,
        title: 'Policy rejected',
        message: `"${policy.title}" (v${policy.version}) was rejected by ${formatPersonName(coo)}: ${reason}`,
        policyDocumentId: policy.id,
      },
      { skipEntityCheck: true, context: 'policies.reject' },
    );

    return updated;
  }

  private async resolveType(typeId?: string, typeName?: string) {
    if (typeId?.trim()) {
      const type = await this.prisma.policyType.findUnique({
        where: { id: typeId.trim() },
      });
      if (!type || !type.isActive) {
        throw new BadRequestException('Policy type not found');
      }
      return type;
    }

    const name = typeName?.trim();
    if (!name) {
      throw new BadRequestException('Select or create a policy type');
    }

    const existing = await this.prisma.policyType.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.policyType.update({
          where: { id: existing.id },
          data: { isActive: true, name },
        });
      }
      return existing;
    }

    return this.prisma.policyType.create({ data: { name } });
  }

  private assertPdf(fileUrl: string, fileName: string) {
    const ext = fileExtension(fileName);
    if (ext && ext !== 'pdf') {
      throw new BadRequestException('Policy documents must be PDF only');
    }
    const parsed = parseDataUrl(fileUrl);
    if (parsed?.mime && parsed.mime !== 'application/pdf') {
      throw new BadRequestException('Policy documents must be PDF only');
    }
  }

  /** HR / COO / DI / Admin see pending + approved + rejected; staff see approved only. */
  private canSeeAllPolicyStatuses(role: Role) {
    return (
      role === Role.HR ||
      role === Role.COO ||
      role === Role.DI ||
      role === Role.ADMIN_LOGISTICS
    );
  }

  private assertCanView(status: PolicyStatus, role: Role) {
    if (this.canSeeAllPolicyStatuses(role)) return;
    if (status !== PolicyStatus.APPROVED) {
      throw new ForbiddenException('Only approved policies are visible');
    }
  }

  private assertHr(role: Role) {
    if (role !== Role.HR) {
      throw new ForbiddenException('Only HR can manage policy uploads');
    }
  }

  private assertCoo(role: Role) {
    if (role !== Role.COO) {
      throw new ForbiddenException('Only COO can approve or reject policies');
    }
  }

  private async assertActor(userId: string, expectedRole: Role) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        status: true,
      },
    });
    if (!user) throw new NotFoundException('Actor not found');
    if (!ACTIVE_STATUSES.includes(user.status)) {
      throw new ForbiddenException('Actor account is not active');
    }
    if (user.role !== expectedRole) {
      throw new ForbiddenException(`Actor must have role ${expectedRole}`);
    }
    return user;
  }
}
