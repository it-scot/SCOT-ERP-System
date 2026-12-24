import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  AssetMovementType,
  AssetStatus,
  NotificationType,
  OnboardingDocumentKind,
  OnboardingStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { formatPersonName } from '../common/person-name';
import { assertOnboardingFile } from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { UserService } from '../users/user.service';
import { AssignOnboardingAssetDto } from './dto/assign-onboarding-asset.dto';
import { CreateOnboardingInviteDto } from './dto/create-invite.dto';
import { EnrollOnboardingDto } from './dto/enroll-onboarding.dto';
import { FindOnboardingQueryDto } from './dto/onboarding-actor.dto';
import {
  PublicOnboardingDocumentDto,
  PublicOnboardingProfileDto,
} from './dto/public-onboarding.dto';
import {
  MAX_MULTI_FILES,
  MULTI_DOC_KINDS,
  REQUIRED_MULTI_DOCS,
  REQUIRED_SINGLE_DOCS,
  TOKEN_PATTERN,
} from './onboarding.constants';

const OPEN_ASSET_STATUSES: OnboardingStatus[] = [
  OnboardingStatus.SUBMITTED,
  OnboardingStatus.CONFIRMED,
];

const listSelect = {
  id: true,
  token: true,
  status: true,
  expectedName: true,
  expectedEmail: true,
  joiningDate: true,
  notes: true,
  firstName: true,
  lastName: true,
  fullName: true,
  dateOfBirth: true,
  submittedAt: true,
  confirmedAt: true,
  enrolledAt: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
  enrolledUserId: true,
  createdBy: {
    select: { id: true, fullName: true, firstName: true, lastName: true },
  },
  enrolledUser: {
    select: {
      id: true,
      email: true,
      employeeId: true,
      fullName: true,
      firstName: true,
      lastName: true,
    },
  },
  _count: { select: { documents: true, assetHolds: true } },
} satisfies Prisma.OnboardingCandidateSelect;

const documentMetaSelect = {
  id: true,
  kind: true,
  fileName: true,
  createdAt: true,
} satisfies Prisma.OnboardingDocumentSelect;

const holdSelect = {
  id: true,
  notes: true,
  assignedAt: true,
  releasedAt: true,
  convertedAt: true,
  assignmentId: true,
  asset: {
    select: {
      id: true,
      assetCode: true,
      name: true,
      type: true,
      category: true,
      status: true,
      condition: true,
    },
  },
  assignedBy: {
    select: { id: true, fullName: true, firstName: true, lastName: true },
  },
} satisfies Prisma.OnboardingAssetHoldSelect;

const INVITE_EXPIRY_DAYS = 7;
const INVITE_EXPIRY_MS = INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000;

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly users: UserService,
  ) {}

  async list(query: FindOnboardingQueryDto) {
    await this.requireActor(query.actorUserId, query.actorRole, [
      Role.HR,
      Role.DI,
    ]);
    const where: Prisma.OnboardingCandidateWhereInput = {};
    if (query.status && query.status !== 'ALL') {
      if (
        !Object.values(OnboardingStatus).includes(
          query.status as OnboardingStatus,
        )
      ) {
        throw new BadRequestException('Unknown onboarding status');
      }
      where.status = query.status as OnboardingStatus;
    }
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { expectedName: { contains: search, mode: 'insensitive' } },
        { expectedEmail: { contains: search, mode: 'insensitive' } },
        { fullName: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.actorRole === Role.DI) {
      where.status = {
        in:
          query.status && query.status !== 'ALL'
            ? [query.status as OnboardingStatus]
            : OPEN_ASSET_STATUSES,
      };
    }

    const rows = await this.prisma.onboardingCandidate.findMany({
      where,
      select: {
        ...listSelect,
        documents: {
          select: documentMetaSelect,
          orderBy: { createdAt: 'asc' },
        },
        assetHolds: {
          where: { releasedAt: null },
          select: holdSelect,
          orderBy: { assignedAt: 'desc' },
        },
      },
      orderBy: [{ joiningDate: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.serializeList(row));
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    await this.requireActor(actorUserId, actorRole, [Role.HR, Role.DI]);
    const row = await this.prisma.onboardingCandidate.findUnique({
      where: { id },
      select: {
        ...listSelect,
        documents: {
          select: { ...documentMetaSelect, fileUrl: true },
          orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }],
        },
        assetHolds: {
          select: holdSelect,
          orderBy: { assignedAt: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException('Onboarding record not found');
    if (
      actorRole === Role.DI &&
      row.status !== OnboardingStatus.SUBMITTED &&
      row.status !== OnboardingStatus.CONFIRMED &&
      row.status !== OnboardingStatus.ENROLLED
    ) {
      throw new ForbiddenException('This candidate is not ready for IT setup');
    }
    return this.serializeDetail(row, actorRole === Role.HR);
  }

  async createInvite(dto: CreateOnboardingInviteDto) {
    await this.requireActor(dto.actorUserId, dto.actorRole, [Role.HR]);
    const joiningDate = this.toDateOnly(dto.joiningDate);
    const created = await this.prisma.onboardingCandidate.create({
      data: {
        token: randomBytes(16).toString('hex'),
        expectedName: dto.expectedName?.trim() || null,
        expectedEmail: dto.expectedEmail?.trim().toLowerCase() || null,
        joiningDate,
        notes: dto.notes?.trim() || null,
        createdById: dto.actorUserId,
      },
      select: {
        ...listSelect,
        documents: { select: documentMetaSelect },
        assetHolds: { where: { releasedAt: null }, select: holdSelect },
      },
    });
    return this.serializeList(created);
  }

  async confirm(id: string, actorUserId: string, actorRole: Role) {
    await this.requireActor(actorUserId, actorRole, [Role.HR]);
    const candidate = await this.requireCandidate(id);
    if (candidate.status !== OnboardingStatus.SUBMITTED) {
      throw new BadRequestException(
        'Only submitted applications can be confirmed',
      );
    }
    await this.assertComplete(candidate.id);
    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        status: OnboardingStatus.CONFIRMED,
        confirmedAt: new Date(),
        confirmedById: actorUserId,
      },
      select: { id: true, fullName: true, firstName: true, lastName: true },
    });
    const name = this.candidateName(updated);
    await this.notifyRole(
      Role.DI,
      NotificationType.ONBOARDING_CONFIRMED,
      'Onboarding confirmed',
      `${name} is confirmed. IT assets can be prepared before joining.`,
      id,
    );
    return this.findOne(id, actorUserId, actorRole);
  }

  async cancel(id: string, actorUserId: string, actorRole: Role) {
    await this.requireActor(actorUserId, actorRole, [Role.HR]);
    const candidate = await this.requireCandidate(id);
    if (candidate.status === OnboardingStatus.ENROLLED) {
      throw new BadRequestException('Enrolled candidates cannot be cancelled');
    }
    if (candidate.status === OnboardingStatus.CANCELLED) {
      throw new BadRequestException('This invitation is already cancelled');
    }
    await this.releaseAllHolds(id, actorUserId);
    await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        status: OnboardingStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });
    return this.findOne(id, actorUserId, actorRole);
  }

  async enroll(id: string, dto: EnrollOnboardingDto) {
    await this.requireActor(dto.actorUserId, dto.actorRole ?? Role.HR, [
      Role.HR,
    ]);
    const candidate = await this.requireCandidate(id);
    if (candidate.status !== OnboardingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Confirm the application before enrolling this employee',
      );
    }
    await this.assertComplete(candidate.id);

    const email = dto.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('SCOT email is required to enroll');
    }

    const createDto: CreateUserDto = {
      ...dto,
      actorRole: Role.HR,
      email,
      firstName: dto.firstName?.trim() || candidate.firstName || undefined,
      lastName: dto.lastName?.trim() || candidate.lastName || undefined,
      fullName: dto.fullName?.trim() || candidate.fullName || '',
      dateOfBirth:
        dto.dateOfBirth ||
        (candidate.dateOfBirth
          ? candidate.dateOfBirth.toISOString().slice(0, 10)
          : undefined),
      joinedAt:
        dto.joinedAt || candidate.joiningDate.toISOString().slice(0, 10),
      personalEmail: dto.personalEmail || candidate.expectedEmail || undefined,
    };

    const documents = await this.prisma.onboardingDocument.findMany({
      where: { candidateId: id },
      orderBy: { createdAt: 'asc' },
    });
    const cv = documents.find((doc) => doc.kind === OnboardingDocumentKind.CV);
    if (cv && !createDto.cvUrl) {
      createDto.cvUrl = cv.fileUrl;
      createDto.cvFileName = cv.fileName;
    }

    const created = await this.users.create(createDto);

    await this.prisma.$transaction(async (tx) => {
      if (documents.length) {
        await tx.employeeDocument.createMany({
          data: documents.map((doc) => ({
            userId: created.id,
            kind: doc.kind,
            fileUrl: doc.fileUrl,
            fileName: doc.fileName,
          })),
        });
      }
      await this.convertHolds(
        id,
        created.id,
        dto.actorUserId,
        created.departmentId ?? null,
        tx,
      );
      await tx.onboardingCandidate.update({
        where: { id },
        data: {
          status: OnboardingStatus.ENROLLED,
          enrolledAt: new Date(),
          enrolledUserId: created.id,
          confirmedAt: candidate.confirmedAt ?? new Date(),
          confirmedById: candidate.confirmedById ?? dto.actorUserId,
        },
      });
    });

    const name = formatPersonName(created);
    await this.notifyRole(
      Role.DI,
      NotificationType.ONBOARDING_ENROLLED,
      'Employee enrolled',
      `${name} has joined the UMS. Held IT assets are now assigned.`,
      id,
    );

    return {
      candidate: await this.findOne(id, dto.actorUserId, Role.HR),
      user: created,
    };
  }

  async assignAsset(id: string, dto: AssignOnboardingAssetDto) {
    await this.requireActor(dto.actorUserId, dto.actorRole, [Role.DI]);
    const candidate = await this.requireCandidate(id);
    if (!OPEN_ASSET_STATUSES.includes(candidate.status)) {
      throw new BadRequestException(
        'Assets can be held after the candidate submits the form',
      );
    }

    const asset = await this.prisma.asset.findUnique({
      where: { id: dto.assetId },
      select: {
        id: true,
        assetCode: true,
        category: true,
        status: true,
      },
    });
    if (!asset) throw new NotFoundException('Asset not found');
    if (asset.category !== AssetCategory.IT) {
      throw new BadRequestException(
        'Only IT assets can be prepared for new joiners',
      );
    }
    if (asset.status !== AssetStatus.AVAILABLE) {
      throw new BadRequestException('Only available IT assets can be held');
    }
    const activeAssignment = await this.prisma.assetAssignment.findFirst({
      where: { assetId: asset.id, returnedAt: null },
      select: { id: true },
    });
    if (activeAssignment) {
      throw new BadRequestException('This asset is already assigned');
    }
    const existingHold = await this.prisma.onboardingAssetHold.findFirst({
      where: { assetId: asset.id, releasedAt: null, convertedAt: null },
      select: { id: true },
    });
    if (existingHold) {
      throw new ConflictException(
        'This asset is already held for another joiner',
      );
    }

    await this.prisma.$transaction([
      this.prisma.onboardingAssetHold.create({
        data: {
          candidateId: id,
          assetId: asset.id,
          assignedById: dto.actorUserId,
          notes: dto.notes?.trim() || null,
        },
      }),
      this.prisma.asset.update({
        where: { id: asset.id },
        data: { status: AssetStatus.ASSIGNED },
      }),
      this.prisma.assetMovement.create({
        data: {
          assetId: asset.id,
          type: AssetMovementType.ASSIGNED,
          description: `Held ${asset.assetCode} for upcoming employee ${this.candidateName(candidate)}`,
          actorId: dto.actorUserId,
          metadata: { onboardingCandidateId: id },
        },
      }),
    ]);

    await this.notifyRole(
      Role.HR,
      NotificationType.ONBOARDING_ASSETS_READY,
      'IT assets prepared',
      `${asset.assetCode} is held for ${this.candidateName(candidate)}.`,
      id,
    );

    return this.findOne(id, dto.actorUserId, dto.actorRole);
  }

  async releaseAsset(
    id: string,
    holdId: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    await this.requireActor(actorUserId, actorRole, [Role.DI, Role.HR]);
    const hold = await this.prisma.onboardingAssetHold.findFirst({
      where: { id: holdId, candidateId: id },
      include: {
        asset: { select: { id: true, assetCode: true, status: true } },
      },
    });
    if (!hold) throw new NotFoundException('Asset hold not found');
    if (hold.releasedAt || hold.convertedAt) {
      throw new BadRequestException('This hold is no longer active');
    }
    await this.releaseHold(hold, actorUserId);
    return this.findOne(id, actorUserId, actorRole);
  }

  async publicInvite(token: string) {
    const candidate = await this.requireToken(token);
    const settings = await this.settings.get();
    const documents = await this.prisma.onboardingDocument.findMany({
      where: { candidateId: candidate.id },
      select: documentMetaSelect,
      orderBy: { createdAt: 'asc' },
    });
    return {
      status: candidate.status,
      expectedName: candidate.expectedName,
      joiningDate: this.dateOnly(candidate.joiningDate),
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      fullName: candidate.fullName,
      dateOfBirth: candidate.dateOfBirth
        ? this.dateOnly(candidate.dateOfBirth)
        : null,
      submittedAt: candidate.submittedAt,
      maxDocumentSizeMB: settings.maxDocumentSizeMB,
      documents,
      open:
        candidate.status === OnboardingStatus.INVITED ||
        (candidate.status === OnboardingStatus.SUBMITTED &&
          !candidate.confirmedAt),
    };
  }

  async savePublicProfile(token: string, dto: PublicOnboardingProfileDto) {
    const candidate = await this.requireOpenToken(token);
    this.assertBirthDate(dto.dateOfBirth);
    await this.prisma.onboardingCandidate.update({
      where: { id: candidate.id },
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        fullName: dto.fullName.trim(),
        dateOfBirth: this.toDateOnly(dto.dateOfBirth),
      },
    });
    return this.publicInvite(token);
  }

  async addPublicDocument(token: string, dto: PublicOnboardingDocumentDto) {
    const candidate = await this.requireOpenToken(token);
    const settings = await this.settings.get();
    await assertOnboardingFile({
      kind: dto.kind === OnboardingDocumentKind.CV ? 'cv' : 'scan',
      fileName: dto.fileName,
      dataUrl: dto.fileUrl,
      maxSizeMB: settings.maxDocumentSizeMB,
    });

    if (MULTI_DOC_KINDS.has(dto.kind)) {
      const count = await this.prisma.onboardingDocument.count({
        where: { candidateId: candidate.id, kind: dto.kind },
      });
      if (count >= MAX_MULTI_FILES) {
        throw new BadRequestException(
          `You can upload up to ${MAX_MULTI_FILES} files for this item`,
        );
      }
    } else {
      await this.prisma.onboardingDocument.deleteMany({
        where: { candidateId: candidate.id, kind: dto.kind },
      });
    }

    await this.prisma.onboardingDocument.create({
      data: {
        candidateId: candidate.id,
        kind: dto.kind,
        fileUrl: dto.fileUrl,
        fileName: dto.fileName.trim(),
      },
    });
    return this.publicInvite(token);
  }

  async removePublicDocument(token: string, documentId: string) {
    const candidate = await this.requireOpenToken(token);
    const existing = await this.prisma.onboardingDocument.findFirst({
      where: { id: documentId, candidateId: candidate.id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Document not found');
    await this.prisma.onboardingDocument.delete({ where: { id: documentId } });
    return this.publicInvite(token);
  }

  async completePublic(token: string) {
    const candidate = await this.requireToken(token);
    if (
      candidate.status !== OnboardingStatus.INVITED &&
      candidate.status !== OnboardingStatus.SUBMITTED
    ) {
      throw new BadRequestException('This onboarding form is closed');
    }
    if (
      !candidate.firstName ||
      !candidate.lastName ||
      !candidate.fullName ||
      !candidate.dateOfBirth
    ) {
      throw new BadRequestException('Save your name and date of birth first');
    }
    await this.assertComplete(candidate.id);

    const firstSubmit = candidate.status === OnboardingStatus.INVITED;
    await this.prisma.onboardingCandidate.update({
      where: { id: candidate.id },
      data: {
        status: OnboardingStatus.SUBMITTED,
        submittedAt: candidate.submittedAt ?? new Date(),
      },
    });

    if (firstSubmit) {
      const name = this.candidateName(candidate);
      await this.notifyRole(
        Role.HR,
        NotificationType.ONBOARDING_SUBMITTED,
        'Onboarding form submitted',
        `${name} submitted onboarding documents and is waiting for confirmation.`,
        candidate.id,
      );
      await this.notifyRole(
        Role.DI,
        NotificationType.ONBOARDING_SUBMITTED,
        'Upcoming employee submitted',
        `${name} submitted onboarding details. IT assets can be prepared.`,
        candidate.id,
      );
    }

    return this.publicInvite(token);
  }

  private async assertComplete(candidateId: string) {
    const docs = await this.prisma.onboardingDocument.findMany({
      where: { candidateId },
      select: { kind: true },
    });
    const counts = new Map<OnboardingDocumentKind, number>();
    for (const doc of docs) {
      counts.set(doc.kind, (counts.get(doc.kind) ?? 0) + 1);
    }
    const missing: string[] = [];
    for (const kind of REQUIRED_SINGLE_DOCS) {
      if (!counts.get(kind)) missing.push(this.kindLabel(kind));
    }
    for (const kind of REQUIRED_MULTI_DOCS) {
      if (!counts.get(kind)) missing.push(this.kindLabel(kind));
    }
    if (missing.length) {
      throw new BadRequestException(
        `Missing required documents: ${missing.join(', ')}`,
      );
    }
  }

  private async convertHolds(
    candidateId: string,
    userId: string,
    actorUserId: string,
    departmentId: string | null,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const holds = await db.onboardingAssetHold.findMany({
      where: { candidateId, releasedAt: null, convertedAt: null },
      include: {
        asset: { select: { id: true, assetCode: true, status: true } },
      },
    });
    const holdAssetIds = holds.map((hold) => hold.assetId);
    const existingActiveRows =
      holdAssetIds.length > 0
        ? await db.assetAssignment.findMany({
            where: { assetId: { in: holdAssetIds }, returnedAt: null },
            select: { assetId: true },
          })
        : [];
    const existingActiveSet = new Set(
      existingActiveRows.map((row) => row.assetId),
    );
    const now = new Date();
    const skippedHoldIds: string[] = [];
    const convertedAssetIds: string[] = [];
    const movements: Prisma.AssetMovementCreateManyInput[] = [];

    for (const hold of holds) {
      if (
        hold.asset.status === AssetStatus.RETIRED ||
        existingActiveSet.has(hold.assetId)
      ) {
        skippedHoldIds.push(hold.id);
        continue;
      }
      const assignment = await db.assetAssignment.create({
        data: {
          assetId: hold.assetId,
          userId,
          assignedById: hold.assignedById,
          notes: hold.notes,
        },
        select: { id: true },
      });
      if (hold.asset.status !== AssetStatus.UNDER_REPAIR) {
        convertedAssetIds.push(hold.assetId);
      } else {
        await db.asset.update({
          where: { id: hold.assetId },
          data: { currentDepartmentId: departmentId },
        });
      }
      await db.onboardingAssetHold.update({
        where: { id: hold.id },
        data: { convertedAt: now, assignmentId: assignment.id },
      });
      movements.push({
        assetId: hold.assetId,
        type: AssetMovementType.ASSIGNED,
        description: `Assigned held ${hold.asset.assetCode} after enrollment`,
        actorId: actorUserId,
        metadata: { onboardingCandidateId: candidateId, userId },
      });
    }

    if (skippedHoldIds.length > 0) {
      await db.onboardingAssetHold.updateMany({
        where: { id: { in: skippedHoldIds } },
        data: { releasedAt: now },
      });
    }
    if (convertedAssetIds.length > 0) {
      await db.asset.updateMany({
        where: { id: { in: convertedAssetIds } },
        data: {
          status: AssetStatus.ASSIGNED,
          currentDepartmentId: departmentId,
        },
      });
    }
    if (movements.length > 0) {
      await db.assetMovement.createMany({ data: movements });
    }
  }

  private async releaseAllHolds(candidateId: string, actorUserId: string) {
    const holds = await this.prisma.onboardingAssetHold.findMany({
      where: { candidateId, releasedAt: null, convertedAt: null },
      include: {
        asset: { select: { id: true, assetCode: true, status: true } },
      },
    });
    if (holds.length === 0) return;

    const now = new Date();
    const assetIds = [...new Set(holds.map((hold) => hold.assetId))];
    await this.prisma.$transaction(async (tx) => {
      await tx.onboardingAssetHold.updateMany({
        where: { id: { in: holds.map((hold) => hold.id) } },
        data: { releasedAt: now },
      });
      const assigned = await tx.assetAssignment.findMany({
        where: { assetId: { in: assetIds }, returnedAt: null },
        select: { assetId: true },
      });
      const stillHeld = await tx.onboardingAssetHold.findMany({
        where: {
          assetId: { in: assetIds },
          releasedAt: null,
          convertedAt: null,
        },
        select: { assetId: true },
      });
      const blocked = new Set([
        ...assigned.map((row) => row.assetId),
        ...stillHeld.map((row) => row.assetId),
      ]);
      const freeIds = [
        ...new Set(
          holds
            .filter(
              (hold) =>
                !blocked.has(hold.assetId) &&
                hold.asset.status !== AssetStatus.UNDER_REPAIR &&
                hold.asset.status !== AssetStatus.RETIRED,
            )
            .map((hold) => hold.assetId),
        ),
      ];
      if (freeIds.length > 0) {
        await tx.asset.updateMany({
          where: { id: { in: freeIds } },
          data: { status: AssetStatus.AVAILABLE },
        });
      }
      await tx.assetMovement.createMany({
        data: holds.map((hold) => ({
          assetId: hold.assetId,
          type: AssetMovementType.RETURNED,
          description: `Released onboarding hold for ${hold.asset.assetCode}`,
          actorId: actorUserId,
        })),
      });
    });
  }

  private async releaseHold(
    hold: {
      id: string;
      assetId: string;
      asset: { id: string; assetCode: string; status: AssetStatus };
    },
    actorUserId: string,
  ) {
    await this.prisma.onboardingAssetHold.update({
      where: { id: hold.id },
      data: { releasedAt: new Date() },
    });
    const stillAssigned = await this.prisma.assetAssignment.findFirst({
      where: { assetId: hold.assetId, returnedAt: null },
      select: { id: true },
    });
    const stillHeld = await this.prisma.onboardingAssetHold.findFirst({
      where: {
        assetId: hold.assetId,
        releasedAt: null,
        convertedAt: null,
      },
      select: { id: true },
    });
    if (
      !stillAssigned &&
      !stillHeld &&
      hold.asset.status !== AssetStatus.UNDER_REPAIR &&
      hold.asset.status !== AssetStatus.RETIRED
    ) {
      await this.prisma.asset.update({
        where: { id: hold.assetId },
        data: { status: AssetStatus.AVAILABLE },
      });
    }
    await this.prisma.assetMovement.create({
      data: {
        assetId: hold.assetId,
        type: AssetMovementType.RETURNED,
        description: `Released onboarding hold for ${hold.asset.assetCode}`,
        actorId: actorUserId,
      },
    });
  }

  private async notifyRole(
    role: Role,
    type: NotificationType,
    title: string,
    message: string,
    candidateId: string,
  ) {
    const users = await this.prisma.user.findMany({
      where: { role, isSystemAdmin: true },
      select: { id: true },
    });
    await this.notifications.createMany(
      users.map((user) => ({
        userId: user.id,
        type,
        title,
        message,
        onboardingCandidateId: candidateId,
      })),
    );
  }

  private async requireActor(
    actorUserId: string,
    actorRole: Role,
    allowed: Role[],
  ) {
    if (!allowed.includes(actorRole)) {
      throw new ForbiddenException('You cannot access onboarding');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true },
    });
    if (!user || user.role !== actorRole) {
      throw new ForbiddenException('Actor does not match this role');
    }
  }

  private async requireCandidate(id: string) {
    const candidate = await this.prisma.onboardingCandidate.findUnique({
      where: { id },
    });
    if (!candidate) throw new NotFoundException('Onboarding record not found');
    return candidate;
  }

  private async requireToken(token: string) {
    if (!TOKEN_PATTERN.test(token)) {
      throw new BadRequestException('Invalid onboarding link');
    }
    const candidate = await this.prisma.onboardingCandidate.findUnique({
      where: { token },
    });
    if (!candidate)
      throw new NotFoundException('This onboarding link is not valid');
    if (candidate.status === OnboardingStatus.CANCELLED) {
      throw new BadRequestException('This onboarding link has been cancelled');
    }
    const isUnconfirmedOpen =
      candidate.status === OnboardingStatus.INVITED ||
      (candidate.status === OnboardingStatus.SUBMITTED &&
        !candidate.confirmedAt);
    if (
      isUnconfirmedOpen &&
      Date.now() - candidate.createdAt.getTime() > INVITE_EXPIRY_MS
    ) {
      throw new BadRequestException(
        'This onboarding link has expired. Please request a new link from HR.',
      );
    }
    return candidate;
  }

  private async requireOpenToken(token: string) {
    const candidate = await this.requireToken(token);
    if (
      candidate.status !== OnboardingStatus.INVITED &&
      candidate.status !== OnboardingStatus.SUBMITTED
    ) {
      throw new BadRequestException('This onboarding form is closed');
    }
    if (
      candidate.status === OnboardingStatus.SUBMITTED &&
      candidate.confirmedAt
    ) {
      throw new BadRequestException(
        'HR has already confirmed this application',
      );
    }
    return candidate;
  }

  private serializeList(
    row: Prisma.OnboardingCandidateGetPayload<{
      select: typeof listSelect & {
        documents: { select: typeof documentMetaSelect };
        assetHolds: { select: typeof holdSelect };
      };
    }>,
  ) {
    return {
      id: row.id,
      token: row.token,
      status: row.status,
      expectedName: row.expectedName,
      expectedEmail: row.expectedEmail,
      joiningDate: this.dateOnly(row.joiningDate),
      notes: row.notes,
      firstName: row.firstName,
      lastName: row.lastName,
      fullName: row.fullName,
      dateOfBirth: row.dateOfBirth ? this.dateOnly(row.dateOfBirth) : null,
      submittedAt: row.submittedAt,
      confirmedAt: row.confirmedAt,
      enrolledAt: row.enrolledAt,
      cancelledAt: row.cancelledAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      enrolledUserId: row.enrolledUserId,
      createdBy: row.createdBy,
      enrolledUser: row.enrolledUser,
      documentCount: row._count.documents,
      documents: row.documents,
      assetHolds: row.assetHolds.filter((hold) => !hold.releasedAt),
      displayName: this.candidateName(row),
    };
  }

  private serializeDetail(
    row: Prisma.OnboardingCandidateGetPayload<{
      select: typeof listSelect & {
        documents: { select: typeof documentMetaSelect & { fileUrl: true } };
        assetHolds: { select: typeof holdSelect };
      };
    }>,
    includeToken: boolean,
  ) {
    return {
      ...this.serializeList({
        ...row,
        documents: row.documents.map(({ fileUrl: _fileUrl, ...meta }) => meta),
      }),
      token: includeToken ? row.token : undefined,
      documents: row.documents,
      assetHolds: row.assetHolds,
    };
  }

  private candidateName(row: {
    firstName?: string | null;
    lastName?: string | null;
    fullName?: string | null;
    expectedName?: string | null;
  }) {
    const short = [row.firstName, row.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return (
      short ||
      row.fullName?.trim() ||
      row.expectedName?.trim() ||
      'Upcoming employee'
    );
  }

  private kindLabel(kind: OnboardingDocumentKind) {
    switch (kind) {
      case OnboardingDocumentKind.NIC:
        return 'NIC scan';
      case OnboardingDocumentKind.BIRTH_CERTIFICATE:
        return 'Birth certificate';
      case OnboardingDocumentKind.POLICE_REPORT:
        return 'Police report';
      case OnboardingDocumentKind.MEDICAL_REPORT:
        return 'Medical report';
      case OnboardingDocumentKind.EDUCATION_CERTIFICATE:
        return 'Education certificates';
      case OnboardingDocumentKind.BANK_PASSBOOK:
        return 'Bank passbook';
      case OnboardingDocumentKind.CV:
        return 'CV';
      case OnboardingDocumentKind.SERVICE_LETTER:
        return 'Service letters';
      default:
        return kind;
    }
  }

  private toDateOnly(value: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) throw new BadRequestException('Date must be YYYY-MM-DD');
    return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`);
  }

  private dateOnly(value: Date) {
    return value.toISOString().slice(0, 10);
  }

  private assertBirthDate(value: string) {
    const date = this.toDateOnly(value);
    const today = new Date();
    if (
      date.getTime() >=
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    ) {
      throw new BadRequestException('Date of birth must be in the past');
    }
    const min = new Date(
      Date.UTC(
        today.getUTCFullYear() - 16,
        today.getUTCMonth(),
        today.getUTCDate(),
      ),
    );
    if (date.getTime() > min.getTime()) {
      throw new BadRequestException('Candidate must be at least 16 years old');
    }
  }
}
