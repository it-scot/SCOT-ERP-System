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
  EmploymentStatus,
  Gender,
  MaritalStatus,
  NotificationType,
  OnboardingDocumentKind,
  OnboardingStatus,
  Prisma,
  Role,
  Title,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { colomboDateKeyForInstant } from '../common/holiday-audience';
import { formatPersonName } from '../common/person-name';
import {
  assertOnboardingFile,
  withDocumentDataUrlMime,
} from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { UserService } from '../users/user.service';
import { AssignOnboardingAssetDto } from './dto/assign-onboarding-asset.dto';
import { CreateOnboardingInviteDto } from './dto/create-invite.dto';
import { EnrollOnboardingDto } from './dto/enroll-onboarding.dto';
import {
  ConfirmOnboardingDto,
  FindOnboardingQueryDto,
} from './dto/onboarding-actor.dto';
import {
  MarkOnboardingAdminReadyDto,
  MarkOnboardingItReadyDto,
  OnboardingPreparationItemDto,
  SubmitHodRequirementsDto,
} from './dto/onboarding-preparation.dto';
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
  employeeId: true,
  departmentId: true,
  department: {
    select: { id: true, name: true, code: true },
  },
  designation: true,
  hodUserId: true,
  hodUser: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
  hodItRequestedItems: true,
  hodItSubmittedAt: true,
  hodAdminRequestedItems: true,
  hodAdminSubmittedAt: true,
  notes: true,
  firstName: true,
  lastName: true,
  fullName: true,
  dateOfBirth: true,
  profileData: true,
  scotEmail: true,
  itReadyAt: true,
  itPreparationItems: true,
  adminReadyAt: true,
  adminPreparationItems: true,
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
  itReadyBy: {
    select: { id: true, fullName: true, firstName: true, lastName: true },
  },
  adminReadyBy: {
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
} satisfies Prisma.OnboardingCandidateSelect;

export type OnboardingPreparationItem = {
  assetId?: string;
  assetCode?: string;
  name: string;
  serialNumber?: string;
  quantity: number;
};

export type OnboardingProfileData = {
  title?: Title;
  gender?: Gender;
  maritalStatus?: MaritalStatus;
  nic?: string;
  phone?: string;
  personalEmail?: string;
  address?: string;
  permanentAddress?: string;
  temporaryAddress?: string;
  passportNumber?: string;
  landline?: string;
  personalMobile2?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  emergencyContactAddress?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankBranch?: string;
  medicalConditions?: string;
  allergies?: string;
  doctorName?: string;
  doctorPhone?: string;
};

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

/** Detail select without heavy base64 document blobs (fetched on-demand via getDocument). */
const detailSelect = {
  ...listSelect,
  documents: {
    select: documentMetaSelect,
    orderBy: [{ kind: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  assetHolds: {
    select: holdSelect,
    orderBy: { assignedAt: 'desc' as const },
  },
} satisfies Prisma.OnboardingCandidateSelect;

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
    const actor = await this.requireActor(query.actorUserId, query.actorRole, [
      Role.HR,
      Role.DI,
      Role.ADMIN_LOGISTICS,
      Role.HOD,
      Role.COO,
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
        { scotEmail: { contains: search, mode: 'insensitive' } },
        { employeeId: { contains: search, mode: 'insensitive' } },
        { designation: { contains: search, mode: 'insensitive' } },
        { fullName: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.actorRole === Role.DI) {
      const allowed = [...OPEN_ASSET_STATUSES, OnboardingStatus.ENROLLED];
      where.status = {
        in:
          query.status && query.status !== 'ALL'
            ? allowed.filter((s) => s === (query.status as OnboardingStatus))
            : allowed,
      };
    } else if (query.actorRole === Role.ADMIN_LOGISTICS) {
      const allowed = [OnboardingStatus.CONFIRMED, OnboardingStatus.ENROLLED];
      where.status = {
        in:
          query.status && query.status !== 'ALL'
            ? allowed.filter((s) => s === (query.status as OnboardingStatus))
            : allowed,
      };
    } else if (query.actorRole === Role.HOD || query.actorRole === Role.COO) {
      const allowed = [OnboardingStatus.CONFIRMED, OnboardingStatus.ENROLLED];
      where.status = {
        in:
          query.status && query.status !== 'ALL'
            ? allowed.filter((s) => s === (query.status as OnboardingStatus))
            : allowed,
      };
      if (query.actorRole === Role.HOD) {
        const hodFilters: Prisma.OnboardingCandidateWhereInput[] = [
          { hodUserId: actor.id },
        ];
        if (actor.departmentId) {
          hodFilters.push({ departmentId: actor.departmentId });
        }
        where.AND = [{ OR: hodFilters }];
      }
    }

    const rows = await this.prisma.onboardingCandidate.findMany({
      where,
      select: {
        ...listSelect,
        _count: { select: { documents: true } },
        assetHolds: {
          where: { releasedAt: null },
          select: holdSelect,
          orderBy: { assignedAt: 'desc' },
        },
      },
      orderBy: [{ joiningDate: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    return rows.map((row) =>
      this.serializeList(row, query.actorRole === Role.HR),
    );
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    const [actor, row] = await Promise.all([
      this.requireActor(actorUserId, actorRole, [
        Role.HR,
        Role.DI,
        Role.ADMIN_LOGISTICS,
        Role.HOD,
        Role.COO,
      ]),
      this.prisma.onboardingCandidate.findUnique({
        where: { id },
        select: detailSelect,
      }),
    ]);
    return this.authorizeAndSerializeDetail(row, actorRole, actor);
  }

  /** Fetch a single onboarding document's fileUrl on demand (avoids shipping 10-40 MB on every open/click). */
  async getDocument(
    candidateId: string,
    documentId: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    const [, doc] = await Promise.all([
      this.requireActor(actorUserId, actorRole, [Role.HR, Role.DI]),
      this.prisma.onboardingDocument.findFirst({
        where: { id: documentId, candidateId },
        select: {
          id: true,
          kind: true,
          fileName: true,
          fileUrl: true,
          createdAt: true,
        },
      }),
    ]);
    if (!doc) throw new NotFoundException('Onboarding document not found');
    return doc;
  }

  private async loadDetail(
    id: string,
    actorRole: Role,
    actor?: { id: string; role: Role; departmentId: string | null },
  ) {
    const row = await this.prisma.onboardingCandidate.findUnique({
      where: { id },
      select: detailSelect,
    });
    return this.authorizeAndSerializeDetail(row, actorRole, actor);
  }

  private authorizeAndSerializeDetail(
    row: Prisma.OnboardingCandidateGetPayload<{
      select: typeof detailSelect;
    }> | null,
    actorRole: Role,
    actor?: { id: string; role: Role; departmentId: string | null },
  ) {
    if (!row) throw new NotFoundException('Onboarding record not found');
    if (
      actorRole === Role.DI &&
      row.status !== OnboardingStatus.SUBMITTED &&
      row.status !== OnboardingStatus.CONFIRMED &&
      row.status !== OnboardingStatus.ENROLLED
    ) {
      throw new ForbiddenException('This candidate is not ready for IT setup');
    }
    if (
      actorRole === Role.ADMIN_LOGISTICS &&
      row.status !== OnboardingStatus.CONFIRMED &&
      row.status !== OnboardingStatus.ENROLLED
    ) {
      throw new ForbiddenException(
        'This candidate is not ready for Administration setup',
      );
    }
    if (actorRole === Role.HOD || actorRole === Role.COO) {
      if (
        row.status !== OnboardingStatus.CONFIRMED &&
        row.status !== OnboardingStatus.ENROLLED
      ) {
        throw new ForbiddenException(
          'This candidate has not been sent to HOD review yet',
        );
      }
      if (
        actorRole === Role.HOD &&
        actor &&
        row.hodUserId !== actor.id &&
        (!actor.departmentId || row.departmentId !== actor.departmentId)
      ) {
        throw new ForbiddenException(
          'You can only view onboarding records for your own department',
        );
      }
    }
    const includeDocuments = actorRole === Role.HR || actorRole === Role.DI;
    return this.serializeDetail(
      includeDocuments ? row : { ...row, documents: [] },
      actorRole === Role.HR,
    );
  }

  async createInvite(dto: CreateOnboardingInviteDto) {
    const joiningDate = this.toDateOnly(dto.joiningDate);
    const joiningKey = this.dateOnly(joiningDate);
    const minJoiningKey = this.addDaysToDateKey(
      colomboDateKeyForInstant(new Date()),
      15,
    );
    if (joiningKey < minJoiningKey) {
      throw new BadRequestException(
        `Joining date must be at least 15 days from today (${minJoiningKey} or later).`,
      );
    }

    const [, department, hodUserId] = await Promise.all([
      this.requireActor(dto.actorUserId, dto.actorRole, [Role.HR]),
      this.prisma.department.findUnique({
        where: { id: dto.departmentId },
        select: { id: true, isActive: true },
      }),
      this.resolveDepartmentHodOrCoo(dto.departmentId),
    ]);
    if (!department || !department.isActive) {
      throw new BadRequestException('Selected department was not found');
    }

    const created = await this.prisma.onboardingCandidate.create({
      data: {
        token: randomBytes(16).toString('hex'),
        expectedName: dto.expectedName?.trim() || null,
        expectedEmail: dto.expectedEmail?.trim().toLowerCase() || null,
        joiningDate,
        departmentId: dto.departmentId,
        designation: dto.designation.trim(),
        hodUserId,
        notes: dto.notes?.trim() || null,
        createdById: dto.actorUserId,
      },
      select: {
        ...listSelect,
        _count: { select: { documents: true } },
        assetHolds: { where: { releasedAt: null }, select: holdSelect },
      },
    });
    return this.serializeList(created, true);
  }

  async confirm(id: string, dto: ConfirmOnboardingDto) {
    const [, candidate] = await Promise.all([
      this.requireActor(dto.actorUserId, dto.actorRole, [Role.HR]),
      this.requireCandidate(id),
      this.assertComplete(id),
    ]);
    if (candidate.status !== OnboardingStatus.SUBMITTED) {
      throw new BadRequestException(
        'Only submitted applications can be confirmed',
      );
    }

    const employeeId = dto.employeeId.trim().toUpperCase();
    const departmentId = dto.departmentId ?? candidate.departmentId;
    const designation = dto.designation?.trim() || candidate.designation;
    if (!departmentId) {
      throw new BadRequestException('Department is required to confirm');
    }
    if (!designation) {
      throw new BadRequestException('Designation is required to confirm');
    }

    const [existingUser, existingCandidate, resolvedHodId, diUsers] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { employeeId },
          select: { id: true },
        }),
        this.prisma.onboardingCandidate.findFirst({
          where: {
            employeeId,
            id: { not: id },
            status: { not: OnboardingStatus.CANCELLED },
          },
          select: { id: true },
        }),
        this.resolveDepartmentHodOrCoo(departmentId),
        this.prisma.user.findMany({
          where: { role: Role.DI, isSystemAdmin: true },
          select: { id: true },
        }),
      ]);
    if (existingUser) {
      throw new ConflictException(
        `Employee ID ${employeeId} is already assigned to a staff member`,
      );
    }
    if (existingCandidate) {
      throw new ConflictException(
        `Employee ID ${employeeId} is already reserved for another onboarding candidate`,
      );
    }

    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        status: OnboardingStatus.CONFIRMED,
        confirmedAt: new Date(),
        confirmedById: dto.actorUserId,
        employeeId,
        departmentId,
        designation,
        hodUserId: resolvedHodId,
      },
      select: detailSelect,
    });
    const name = this.candidateName(updated);
    const notices: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      onboardingCandidateId: string;
    }> = [];

    if (resolvedHodId) {
      notices.push({
        userId: resolvedHodId,
        type: NotificationType.ONBOARDING_CONFIRMED,
        title: 'URGENT · Onboarding requirements needed',
        message: `HR confirmed ${name} (ID ${employeeId} · ${designation}). Please submit Required IT Assets & Required Admin Items today.`,
        onboardingCandidateId: id,
      });
    }

    for (const di of diUsers) {
      if (di.id === resolvedHodId) continue;
      notices.push({
        userId: di.id,
        type: NotificationType.ONBOARDING_CONFIRMED,
        title: 'Onboarding confirmed by HR',
        message: `${name} (ID ${employeeId}) is confirmed. Waiting for HOD IT requirements.`,
        onboardingCandidateId: id,
      });
    }

    if (notices.length > 0) {
      await this.notifications.createMany(notices, this.prisma, {
        skipEntityCheck: true,
      });
    }

    return this.authorizeAndSerializeDetail(updated, dto.actorRole);
  }

  async submitHodItRequirements(id: string, dto: SubmitHodRequirementsDto) {
    const items = [
      ...new Set(dto.items.map((item) => item.trim()).filter(Boolean)),
    ];
    if (items.length === 0) {
      throw new BadRequestException('Select or add at least one IT item');
    }

    const [actor, candidate, recipients] = await Promise.all([
      this.requireActor(dto.actorUserId, dto.actorRole, [Role.HOD, Role.COO]),
      this.requireCandidate(id),
      this.prisma.user.findMany({
        where: {
          role: { in: [Role.DI, Role.HR] },
          isSystemAdmin: true,
        },
        select: { id: true, role: true },
      }),
    ]);
    this.assertHodCanManageCandidate(candidate, actor);
    if (candidate.status !== OnboardingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Candidate must be confirmed by HR before submitting requirements',
      );
    }
    if (candidate.hodItSubmittedAt) {
      throw new ConflictException(
        'Required IT assets have already been submitted for this employee',
      );
    }

    const name = this.candidateName(candidate);
    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        hodItRequestedItems: items,
        hodItSubmittedAt: new Date(),
      },
      select: detailSelect,
    });
    if (recipients.length > 0) {
      await this.notifications.safeCreateMany(
        recipients.map((user) => ({
          userId: user.id,
          type: NotificationType.ONBOARDING_CONFIRMED,
          title:
            user.role === Role.DI
              ? 'URGENT · HOD requested IT assets'
              : 'HOD submitted IT asset requirements',
          message:
            user.role === Role.DI
              ? `HOD requested ${items.length} IT item${items.length === 1 ? '' : 's'} for ${name}. Prepare items & @scot.lk email and mark IT Ready.`
              : `HOD submitted ${items.length} required IT item${items.length === 1 ? '' : 's'} for ${name}.`,
          onboardingCandidateId: id,
        })),
        {
          skipEntityCheck: true,
          context: 'onboarding.submitHodItRequirements',
        },
      );
    }

    return this.authorizeAndSerializeDetail(updated, dto.actorRole, actor);
  }

  async submitHodAdminRequirements(id: string, dto: SubmitHodRequirementsDto) {
    const items = [
      ...new Set(dto.items.map((item) => item.trim()).filter(Boolean)),
    ];
    if (items.length === 0) {
      throw new BadRequestException('Select or add at least one Admin item');
    }

    const [actor, candidate, recipients] = await Promise.all([
      this.requireActor(dto.actorUserId, dto.actorRole, [Role.HOD, Role.COO]),
      this.requireCandidate(id),
      this.prisma.user.findMany({
        where: {
          role: { in: [Role.ADMIN_LOGISTICS, Role.HR] },
          isSystemAdmin: true,
        },
        select: { id: true, role: true },
      }),
    ]);
    this.assertHodCanManageCandidate(candidate, actor);
    if (candidate.status !== OnboardingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Candidate must be confirmed by HR before submitting requirements',
      );
    }
    if (candidate.hodAdminSubmittedAt) {
      throw new ConflictException(
        'Required Admin items have already been submitted for this employee',
      );
    }

    const name = this.candidateName(candidate);
    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        hodAdminRequestedItems: items,
        hodAdminSubmittedAt: new Date(),
      },
      select: detailSelect,
    });
    if (recipients.length > 0) {
      await this.notifications.safeCreateMany(
        recipients.map((user) => ({
          userId: user.id,
          type: NotificationType.ONBOARDING_CONFIRMED,
          title:
            user.role === Role.ADMIN_LOGISTICS
              ? 'URGENT · HOD requested Admin assets'
              : 'HOD submitted Admin item requirements',
          message:
            user.role === Role.ADMIN_LOGISTICS
              ? candidate.itReadyAt
                ? `HOD requested ${items.length} Admin item${items.length === 1 ? '' : 's'} for ${name}. IT is already ready — please prepare Admin assets now.`
                : `HOD requested ${items.length} Admin item${items.length === 1 ? '' : 's'} for ${name}. Prepare items once IT marks Ready.`
              : `HOD submitted ${items.length} required Admin item${items.length === 1 ? '' : 's'} for ${name}.`,
          onboardingCandidateId: id,
        })),
        {
          skipEntityCheck: true,
          context: 'onboarding.submitHodAdminRequirements',
        },
      );
    }

    return this.authorizeAndSerializeDetail(updated, dto.actorRole, actor);
  }

  async cancel(id: string, actorUserId: string, actorRole: Role) {
    const [, candidate] = await Promise.all([
      this.requireActor(actorUserId, actorRole, [Role.HR]),
      this.requireCandidate(id),
    ]);
    if (candidate.status === OnboardingStatus.ENROLLED) {
      throw new BadRequestException('Enrolled candidates cannot be cancelled');
    }
    if (candidate.status === OnboardingStatus.CANCELLED) {
      throw new BadRequestException('This invitation is already cancelled');
    }
    await this.releaseAllHolds(id, actorUserId);
    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: {
        status: OnboardingStatus.CANCELLED,
        cancelledAt: new Date(),
      },
      select: detailSelect,
    });
    if (
      candidate.status === OnboardingStatus.CONFIRMED ||
      candidate.status === OnboardingStatus.SUBMITTED
    ) {
      const name = this.candidateName(candidate);
      const notifyStaff = await this.prisma.user.findMany({
        where: {
          role: { in: [Role.DI, Role.ADMIN_LOGISTICS] },
          isSystemAdmin: true,
        },
        select: { id: true },
      });
      const recipientIds = new Set(notifyStaff.map((u) => u.id));
      if (candidate.hodUserId) recipientIds.add(candidate.hodUserId);
      recipientIds.delete(actorUserId);
      if (recipientIds.size > 0) {
        await this.notifications.safeCreateMany(
          [...recipientIds].map((userId) => ({
            userId,
            type: NotificationType.ONBOARDING_UPDATED,
            title: 'Onboarding cancelled',
            message: `HR cancelled onboarding for ${name}. Any held IT/Admin assets have been released back to inventory.`,
            onboardingCandidateId: id,
          })),
          { skipEntityCheck: true, context: 'onboarding.cancel' },
        );
      }
    }
    return this.authorizeAndSerializeDetail(updated, actorRole);
  }

  async updateJoiningDate(
    id: string,
    joiningDateRaw: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    const joiningDate = this.toDateOnly(joiningDateRaw);
    const [, candidate] = await Promise.all([
      this.requireActor(actorUserId, actorRole, [Role.HR]),
      this.requireCandidate(id),
    ]);
    if (
      candidate.status === OnboardingStatus.ENROLLED ||
      candidate.status === OnboardingStatus.CANCELLED
    ) {
      throw new BadRequestException(
        'Cannot change the joining date for an enrolled or cancelled record',
      );
    }
    const updated = await this.prisma.onboardingCandidate.update({
      where: { id },
      data: { joiningDate },
      select: detailSelect,
    });
    if (
      candidate.status === OnboardingStatus.CONFIRMED ||
      candidate.status === OnboardingStatus.SUBMITTED
    ) {
      const name = this.candidateName(candidate);
      const joiningKey = this.dateOnly(joiningDate);
      const notifyStaff = await this.prisma.user.findMany({
        where: {
          role: { in: [Role.DI, Role.ADMIN_LOGISTICS] },
          isSystemAdmin: true,
        },
        select: { id: true },
      });
      const recipientIds = new Set(notifyStaff.map((u) => u.id));
      if (candidate.hodUserId) recipientIds.add(candidate.hodUserId);
      recipientIds.delete(actorUserId);
      if (recipientIds.size > 0) {
        await this.notifications.safeCreateMany(
          [...recipientIds].map((userId) => ({
            userId,
            type: NotificationType.ONBOARDING_UPDATED,
            title: 'Onboarding joining date updated',
            message: `HR updated ${name}'s joining date to ${joiningKey}. Please align preparation accordingly.`,
            onboardingCandidateId: id,
          })),
          { skipEntityCheck: true, context: 'onboarding.updateJoiningDate' },
        );
      }
    }
    return this.authorizeAndSerializeDetail(updated, actorRole);
  }

  async remove(id: string, actorUserId: string, actorRole: Role) {
    const [, candidate] = await Promise.all([
      this.requireActor(actorUserId, actorRole, [Role.HR]),
      this.requireCandidate(id),
    ]);
    if (candidate.status === OnboardingStatus.ENROLLED) {
      throw new BadRequestException('Enrolled candidates cannot be deleted');
    }
    await this.releaseAllHolds(id, actorUserId);
    await this.prisma.$transaction(async (tx) => {
      await tx.notification.deleteMany({
        where: { onboardingCandidateId: id },
      });
      await tx.onboardingCandidate.delete({
        where: { id },
      });
    });
    return { deleted: true, id };
  }

  async markItReady(id: string, dto: MarkOnboardingItReadyDto) {
    const scotEmail = dto.scotEmail.trim().toLowerCase();
    if (!scotEmail.endsWith('@scot.lk')) {
      throw new BadRequestException(
        'Official email must be a valid @scot.lk address',
      );
    }

    const [, candidate, existingUser, existingCandidate, recipients] =
      await Promise.all([
        this.requireActor(dto.actorUserId, dto.actorRole, [Role.DI]),
        this.requireCandidate(id),
        this.prisma.user.findUnique({
          where: { email: scotEmail },
          select: { id: true },
        }),
        this.prisma.onboardingCandidate.findFirst({
          where: {
            scotEmail,
            id: { not: id },
            status: { not: OnboardingStatus.CANCELLED },
          },
          select: { id: true },
        }),
        this.prisma.user.findMany({
          where: {
            role: { in: [Role.ADMIN_LOGISTICS, Role.HR] },
            isSystemAdmin: true,
          },
          select: { id: true, role: true },
        }),
      ]);
    if (candidate.status !== OnboardingStatus.CONFIRMED) {
      throw new BadRequestException(
        'HR must confirm the application before IT preparation can be completed',
      );
    }
    if (!candidate.hodItSubmittedAt) {
      throw new BadRequestException(
        'Waiting for the department HOD to submit required IT assets & software first',
      );
    }
    if (candidate.itReadyAt) {
      throw new ConflictException('IT preparation is already marked ready');
    }
    if (existingUser) {
      throw new ConflictException(
        `Email ${scotEmail} is already registered to another staff member`,
      );
    }
    if (existingCandidate) {
      throw new ConflictException(
        `Email ${scotEmail} is already reserved for another onboarding candidate`,
      );
    }

    const { normalized: prepared, updated } =
      await this.prepareAndHoldStageItems(
        id,
        this.candidateName(candidate),
        dto.actorUserId,
        dto.items,
        AssetCategory.IT,
        {
          scotEmail,
          itReadyAt: new Date(),
          itReadyById: dto.actorUserId,
        },
      );

    const name = this.candidateName(candidate);
    if (recipients.length > 0) {
      await this.notifications.createMany(
        recipients.map((user) => ({
          userId: user.id,
          type: NotificationType.ONBOARDING_ASSETS_READY,
          title:
            user.role === Role.ADMIN_LOGISTICS
              ? 'Admin onboarding assets needed'
              : 'IT onboarding preparation ready',
          message:
            user.role === Role.ADMIN_LOGISTICS
              ? `IT completed setup for ${name} (${scotEmail}). Please prepare Admin assets next.`
              : `IT marked ${prepared.length} item${prepared.length === 1 ? '' : 's'} & ${scotEmail} ready for ${name}. Waiting for Admin assets.`,
          onboardingCandidateId: id,
        })),
        this.prisma,
        { skipEntityCheck: true },
      );
    }

    return this.authorizeAndSerializeDetail(updated, dto.actorRole);
  }

  async markAdminReady(id: string, dto: MarkOnboardingAdminReadyDto) {
    const [, candidate, hrUsers] = await Promise.all([
      this.requireActor(dto.actorUserId, dto.actorRole, [Role.ADMIN_LOGISTICS]),
      this.requireCandidate(id),
      this.prisma.user.findMany({
        where: { role: Role.HR, isSystemAdmin: true },
        select: { id: true },
      }),
    ]);
    if (candidate.status !== OnboardingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Candidate must be confirmed by HR before Admin preparation',
      );
    }
    if (!candidate.itReadyAt) {
      throw new BadRequestException(
        'IT preparation must be completed before Admin assets can be marked ready',
      );
    }
    if (!candidate.hodAdminSubmittedAt) {
      throw new BadRequestException(
        'Waiting for the department HOD to submit required Admin items first',
      );
    }
    if (candidate.adminReadyAt) {
      throw new ConflictException('Admin preparation is already marked ready');
    }

    const { normalized: prepared, updated } =
      await this.prepareAndHoldStageItems(
        id,
        this.candidateName(candidate),
        dto.actorUserId,
        dto.items,
        AssetCategory.NON_IT,
        {
          adminReadyAt: new Date(),
          adminReadyById: dto.actorUserId,
        },
      );

    const name = this.candidateName(candidate);
    const joiningKey = this.dateOnly(candidate.joiningDate);
    const adminReadyNotices = hrUsers.map((user) => ({
      userId: user.id,
      type: NotificationType.ONBOARDING_ASSETS_READY,
      title: 'Onboarding ready for joining date',
      message: `Admin marked ${prepared.length} item${prepared.length === 1 ? '' : 's'} ready for ${name}. Ready to enroll on ${joiningKey}.`,
      onboardingCandidateId: id,
    }));
    if (
      candidate.hodUserId &&
      !adminReadyNotices.some((n) => n.userId === candidate.hodUserId)
    ) {
      adminReadyNotices.push({
        userId: candidate.hodUserId,
        type: NotificationType.ONBOARDING_ASSETS_READY,
        title: 'Onboarding setup complete',
        message: `IT & Admin preparations for ${name} are complete ahead of joining date ${joiningKey}.`,
        onboardingCandidateId: id,
      });
    }
    if (adminReadyNotices.length > 0) {
      await this.notifications.safeCreateMany(adminReadyNotices, {
        skipEntityCheck: true,
        context: 'onboarding.markAdminReady',
      });
    }

    return this.authorizeAndSerializeDetail(updated, dto.actorRole);
  }

  private async prepareAndHoldStageItems(
    candidateId: string,
    candidateName: string,
    actorUserId: string,
    items: OnboardingPreparationItemDto[],
    category: AssetCategory,
    stageUpdate:
      | { scotEmail: string; itReadyAt: Date; itReadyById: string }
      | { adminReadyAt: Date; adminReadyById: string },
  ): Promise<{
    normalized: OnboardingPreparationItem[];
    updated: Prisma.OnboardingCandidateGetPayload<{
      select: typeof detailSelect;
    }>;
  }> {
    const requestedAssetIds = [
      ...new Set(
        items
          .map((item) => item.assetId?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    ];

    const assetMap = new Map<
      string,
      {
        id: string;
        assetCode: string;
        name: string;
        serialNumber: string;
        category: AssetCategory;
        status: AssetStatus;
      }
    >();
    const toHoldIds: string[] = [];

    if (requestedAssetIds.length > 0) {
      const [assets, activeAssignments, activeHolds] = await Promise.all([
        this.prisma.asset.findMany({
          where: { id: { in: requestedAssetIds } },
          select: {
            id: true,
            assetCode: true,
            name: true,
            serialNumber: true,
            category: true,
            status: true,
          },
        }),
        this.prisma.assetAssignment.findMany({
          where: { assetId: { in: requestedAssetIds }, returnedAt: null },
          select: { assetId: true },
        }),
        this.prisma.onboardingAssetHold.findMany({
          where: {
            assetId: { in: requestedAssetIds },
            releasedAt: null,
            convertedAt: null,
          },
          select: { assetId: true, candidateId: true },
        }),
      ]);

      for (const asset of assets) assetMap.set(asset.id, asset);
      const assignedSet = new Set(activeAssignments.map((row) => row.assetId));
      const heldByOtherSet = new Set(
        activeHolds
          .filter((row) => row.candidateId !== candidateId)
          .map((row) => row.assetId),
      );
      const alreadyHeldHereSet = new Set(
        activeHolds
          .filter((row) => row.candidateId === candidateId)
          .map((row) => row.assetId),
      );

      for (const assetId of requestedAssetIds) {
        const asset = assetMap.get(assetId);
        if (!asset) {
          throw new NotFoundException(
            'One of the selected assets was not found',
          );
        }
        if (asset.category !== category) {
          throw new BadRequestException(
            category === AssetCategory.IT
              ? `${asset.assetCode} is not an IT asset`
              : `${asset.assetCode} is not an Admin (Non-IT) asset`,
          );
        }
        if (alreadyHeldHereSet.has(asset.id)) continue;
        if (
          asset.status !== AssetStatus.AVAILABLE ||
          assignedSet.has(asset.id)
        ) {
          throw new BadRequestException(
            `${asset.assetCode} is not available to reserve`,
          );
        }
        if (heldByOtherSet.has(asset.id)) {
          throw new ConflictException(
            `${asset.assetCode} is already held for another joiner`,
          );
        }
        toHoldIds.push(asset.id);
      }
    }

    const normalized: OnboardingPreparationItem[] = items.map((item) => {
      const asset = item.assetId ? assetMap.get(item.assetId) : undefined;
      return {
        ...(asset ? { assetId: asset.id, assetCode: asset.assetCode } : {}),
        name: item.name.trim() || asset?.name || 'Asset',
        ...(item.serialNumber?.trim() || asset?.serialNumber
          ? {
              serialNumber:
                item.serialNumber?.trim() || asset?.serialNumber || undefined,
            }
          : {}),
        quantity: item.quantity,
      };
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      if (toHoldIds.length > 0) {
        await tx.onboardingAssetHold.createMany({
          data: toHoldIds.map((assetId) => ({
            candidateId,
            assetId,
            assignedById: actorUserId,
            notes:
              category === AssetCategory.IT
                ? 'Prepared during IT onboarding readiness'
                : 'Prepared during Admin onboarding readiness',
          })),
        });
        await tx.asset.updateMany({
          where: { id: { in: toHoldIds } },
          data: { status: AssetStatus.ASSIGNED },
        });
        await tx.assetMovement.createMany({
          data: toHoldIds.map((assetId) => ({
            assetId,
            type: AssetMovementType.ASSIGNED,
            description: `Held ${assetMap.get(assetId)?.assetCode ?? assetId} for upcoming employee ${candidateName}`,
            actorId: actorUserId,
            metadata: { onboardingCandidateId: candidateId },
          })),
        });
      }

      return tx.onboardingCandidate.update({
        where: { id: candidateId },
        data:
          'scotEmail' in stageUpdate
            ? {
                scotEmail: stageUpdate.scotEmail,
                itReadyAt: stageUpdate.itReadyAt,
                itReadyById: stageUpdate.itReadyById,
                itPreparationItems: normalized as Prisma.InputJsonValue,
              }
            : {
                adminReadyAt: stageUpdate.adminReadyAt,
                adminReadyById: stageUpdate.adminReadyById,
                adminPreparationItems: normalized as Prisma.InputJsonValue,
              },
        select: detailSelect,
      });
    });

    return { normalized, updated };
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
    if (!candidate.hodItSubmittedAt || !candidate.hodAdminSubmittedAt) {
      throw new BadRequestException(
        'The department HOD must submit required IT and Admin items before enrolling',
      );
    }
    if (!candidate.itReadyAt) {
      throw new BadRequestException(
        'Digital Infrastructure must complete IT assets & SCOT email setup before enrolling',
      );
    }
    if (!candidate.adminReadyAt) {
      throw new BadRequestException(
        'Admin & Logistics must complete Admin assets setup before enrolling',
      );
    }
    const todayKey = colomboDateKeyForInstant(new Date());
    const joiningKey = this.dateOnly(candidate.joiningDate);
    if (todayKey !== joiningKey) {
      throw new BadRequestException(
        `Employee can only be enrolled on their joining date (${joiningKey}).`,
      );
    }
    await this.assertComplete(candidate.id);

    const email =
      dto.email?.trim().toLowerCase() ||
      candidate.scotEmail?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('SCOT email is required to enroll');
    }

    const profile = this.readProfileData(candidate.profileData);
    const mergedPersonalEmail =
      dto.personalEmail?.trim() ||
      profile.personalEmail ||
      candidate.expectedEmail ||
      undefined;
    const mergedPhone = dto.phone?.trim() || profile.phone || undefined;
    const mergedAddress =
      dto.address?.trim() ||
      profile.address ||
      profile.permanentAddress ||
      undefined;

    const mergedPersonalInfo = {
      passportNumber:
        dto.personalInfo?.passportNumber?.trim() ||
        profile.passportNumber ||
        undefined,
      permanentAddress:
        dto.personalInfo?.permanentAddress?.trim() ||
        profile.permanentAddress ||
        profile.address ||
        undefined,
      temporaryAddress:
        dto.personalInfo?.temporaryAddress?.trim() ||
        profile.temporaryAddress ||
        undefined,
      landline:
        dto.personalInfo?.landline?.trim() || profile.landline || undefined,
      personalMobile1: dto.personalInfo?.personalMobile1?.trim() || mergedPhone,
      personalMobile2:
        dto.personalInfo?.personalMobile2?.trim() ||
        profile.personalMobile2 ||
        undefined,
      personalEmail:
        dto.personalInfo?.personalEmail?.trim() || mergedPersonalEmail,
      medicalConditions:
        dto.personalInfo?.medicalConditions?.trim() ||
        profile.medicalConditions ||
        undefined,
      allergies:
        dto.personalInfo?.allergies?.trim() || profile.allergies || undefined,
      doctorName:
        dto.personalInfo?.doctorName?.trim() || profile.doctorName || undefined,
      doctorPhone:
        dto.personalInfo?.doctorPhone?.trim() ||
        profile.doctorPhone ||
        undefined,
      bankName:
        dto.personalInfo?.bankName?.trim() || profile.bankName || undefined,
      bankAccountNumber:
        dto.personalInfo?.bankAccountNumber?.trim() ||
        profile.bankAccountNumber ||
        undefined,
      bankBranch:
        dto.personalInfo?.bankBranch?.trim() || profile.bankBranch || undefined,
    };
    const hasPersonalInfo = Object.values(mergedPersonalInfo).some(Boolean);

    const createDto: CreateUserDto = {
      ...dto,
      actorRole: Role.HR,
      email,
      employeeId: dto.employeeId?.trim() || candidate.employeeId || undefined,
      departmentId: dto.departmentId || candidate.departmentId || undefined,
      designation: dto.designation?.trim() || candidate.designation || '',
      title: dto.title ?? profile.title,
      gender: dto.gender ?? profile.gender,
      maritalStatus: dto.maritalStatus ?? profile.maritalStatus,
      firstName: dto.firstName?.trim() || candidate.firstName || undefined,
      lastName: dto.lastName?.trim() || candidate.lastName || undefined,
      fullName: dto.fullName?.trim() || candidate.fullName || '',
      nic: dto.nic?.trim() || profile.nic || undefined,
      phone: mergedPhone,
      address: mergedAddress,
      emergencyContactName:
        dto.emergencyContactName?.trim() ||
        profile.emergencyContactName ||
        undefined,
      emergencyContactRelationship:
        dto.emergencyContactRelationship?.trim() ||
        profile.emergencyContactRelationship ||
        undefined,
      emergencyContactPhone:
        dto.emergencyContactPhone?.trim() ||
        profile.emergencyContactPhone ||
        undefined,
      emergencyContactAddress:
        dto.emergencyContactAddress?.trim() ||
        profile.emergencyContactAddress ||
        undefined,
      dateOfBirth:
        dto.dateOfBirth ||
        (candidate.dateOfBirth
          ? candidate.dateOfBirth.toISOString().slice(0, 10)
          : undefined),
      joinedAt:
        dto.joinedAt || candidate.joiningDate.toISOString().slice(0, 10),
      personalEmail: mergedPersonalEmail,
      personalInfo: hasPersonalInfo ? mergedPersonalInfo : undefined,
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

    try {
      await this.prisma.$transaction(async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT id FROM "onboarding_candidates" WHERE id = ${id} FOR UPDATE`;
        }
        const locked = await tx.onboardingCandidate.findUnique({
          where: { id },
          select: { status: true, enrolledUserId: true, confirmedAt: true, confirmedById: true },
        });
        if (
          !locked ||
          locked.enrolledUserId ||
          (locked.status !== OnboardingStatus.CONFIRMED &&
            locked.status !== OnboardingStatus.SUBMITTED)
        ) {
          throw new ConflictException(
            'This onboarding candidate has already been enrolled or cancelled',
          );
        }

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
            confirmedAt: locked.confirmedAt ?? new Date(),
            confirmedById: locked.confirmedById ?? dto.actorUserId,
          },
        });
      });
    } catch (error) {
      // Compensating cleanup so partial enrollment failures never leave orphan User rows.
      await this.prisma.user
        .delete({ where: { id: created.id } })
        .catch(() => undefined);
      throw error;
    }

    const name = formatPersonName(created);
    const enrolledRecipients = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.DI, Role.ADMIN_LOGISTICS] },
        isSystemAdmin: true,
      },
      select: { id: true, role: true },
    });
    const enrolledNotices: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      onboardingCandidateId: string;
    }> = enrolledRecipients.map((user) => ({
      userId: user.id,
      type: NotificationType.ONBOARDING_ENROLLED,
      title: 'Employee enrolled',
      message:
        user.role === Role.DI
          ? `${name} has joined SCOT Campus UMS. Held IT assets are now assigned.`
          : `${name} has joined SCOT Campus UMS. Held Admin assets are now assigned.`,
      onboardingCandidateId: id,
    }));
    if (
      candidate.hodUserId &&
      !enrolledNotices.some((notice) => notice.userId === candidate.hodUserId)
    ) {
      enrolledNotices.push({
        userId: candidate.hodUserId,
        type: NotificationType.ONBOARDING_ENROLLED,
        title: 'New team member enrolled',
        message: `${name} has officially joined your department and is now active in SCOT Campus UMS.`,
        onboardingCandidateId: id,
      });
    }
    enrolledNotices.push({
      userId: created.id,
      type: NotificationType.ONBOARDING_ENROLLED,
      title: 'Welcome to SCOT Campus UMS',
      message: `Your profile is active! Review your assigned assets, campus policies, and team schedule from the sidebar.`,
      onboardingCandidateId: id,
    });
    if (enrolledNotices.length > 0) {
      await this.notifications.safeCreateMany(enrolledNotices, {
        skipEntityCheck: true,
        context: 'onboarding.enroll',
      });
    }

    return {
      candidate: await this.loadDetail(id, Role.HR),
      user: created,
    };
  }

  async assignAsset(id: string, dto: AssignOnboardingAssetDto) {
    await this.requireActor(dto.actorUserId, dto.actorRole, [
      Role.DI,
      Role.ADMIN_LOGISTICS,
    ]);
    const expectedCategory =
      dto.actorRole === Role.DI ? AssetCategory.IT : AssetCategory.NON_IT;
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
    if (asset.category !== expectedCategory) {
      throw new BadRequestException(
        expectedCategory === AssetCategory.IT
          ? 'Only IT assets can be held by Digital Infrastructure'
          : 'Only Non-IT assets can be held by Admin & Logistics',
      );
    }
    if (asset.status !== AssetStatus.AVAILABLE) {
      throw new BadRequestException('Only available assets can be held');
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

    const joiningKey = this.dateOnly(candidate.joiningDate);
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
        data: {
          status: AssetStatus.ASSIGNED,
          ...(dto.condition ? { condition: dto.condition } : {}),
        },
      }),
      this.prisma.assetMovement.create({
        data: {
          assetId: asset.id,
          type: AssetMovementType.ASSIGNED,
          description: `Held ${asset.assetCode} for onboarding employee ${this.candidateName(candidate)} (Joining ${joiningKey})`,
          actorId: dto.actorUserId,
          metadata: {
            onboardingCandidateId: id,
            joiningDate: joiningKey,
            category: expectedCategory,
          },
        },
      }),
    ]);

    await this.notifyRole(
      Role.HR,
      NotificationType.ONBOARDING_ASSETS_READY,
      expectedCategory === AssetCategory.IT
        ? 'IT assets prepared'
        : 'Admin assets prepared',
      `${asset.assetCode} is held for ${this.candidateName(candidate)} (Joining ${joiningKey}).`,
      id,
    );

    return this.loadDetail(id, dto.actorRole);
  }

  async releaseAsset(
    id: string,
    holdId: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    await this.requireActor(actorUserId, actorRole, [
      Role.DI,
      Role.ADMIN_LOGISTICS,
      Role.HR,
    ]);
    const hold = await this.prisma.onboardingAssetHold.findFirst({
      where: { id: holdId, candidateId: id },
      include: {
        asset: {
          select: { id: true, assetCode: true, status: true, category: true },
        },
      },
    });
    if (!hold) throw new NotFoundException('Asset hold not found');
    if (
      (actorRole === Role.DI && hold.asset.category !== AssetCategory.IT) ||
      (actorRole === Role.ADMIN_LOGISTICS &&
        hold.asset.category !== AssetCategory.NON_IT)
    ) {
      throw new ForbiddenException(
        'You can only release asset holds within your own category',
      );
    }
    if (hold.releasedAt || hold.convertedAt) {
      throw new BadRequestException('This hold is no longer active');
    }
    await this.releaseHold(hold, actorUserId);
    return this.loadDetail(id, actorRole);
  }

  async publicInvite(token: string) {
    const candidate = await this.requireToken(token);
    return this.buildPublicInvite(candidate);
  }

  private async buildPublicInvite(
    candidate: Awaited<ReturnType<OnboardingService['requireToken']>>,
    maxDocumentSizeMB?: number,
  ) {
    const isOpen = candidate.status === OnboardingStatus.INVITED;
    // Once submitted/confirmed/enrolled/cancelled, never expose full candidate PII
    // (NIC, bank details, medical data, documents) via the unauthenticated public token.
    if (!isOpen) {
      return {
        status: candidate.status,
        expectedName: candidate.expectedName,
        expectedEmail: null,
        joiningDate: this.dateOnly(candidate.joiningDate),
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        fullName: null,
        dateOfBirth: null,
        profileData: {},
        submittedAt: candidate.submittedAt,
        maxDocumentSizeMB: maxDocumentSizeMB ?? 5,
        documents: [],
        open: false,
      };
    }
    const [resolvedMaxSize, documents] = await Promise.all([
      maxDocumentSizeMB !== undefined
        ? Promise.resolve(maxDocumentSizeMB)
        : this.settings.getUploadLimits().then((s) => s.maxDocumentSizeMB),
      this.prisma.onboardingDocument.findMany({
        where: { candidateId: candidate.id },
        select: documentMetaSelect,
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const profileData = this.readProfileData(candidate.profileData);
    return {
      status: candidate.status,
      expectedName: candidate.expectedName,
      expectedEmail: candidate.expectedEmail,
      joiningDate: this.dateOnly(candidate.joiningDate),
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      fullName: candidate.fullName,
      dateOfBirth: candidate.dateOfBirth
        ? this.dateOnly(candidate.dateOfBirth)
        : null,
      profileData,
      submittedAt: candidate.submittedAt,
      maxDocumentSizeMB: resolvedMaxSize,
      documents,
      open: true,
    };
  }

  async savePublicProfile(token: string, dto: PublicOnboardingProfileDto) {
    const candidate = await this.requireOpenToken(token);
    this.assertBirthDate(dto.dateOfBirth);
    const existing = this.readProfileData(candidate.profileData);
    const nextProfile: OnboardingProfileData = {
      ...existing,
      title: dto.title ?? existing.title,
      gender: dto.gender ?? existing.gender,
      maritalStatus: dto.maritalStatus ?? existing.maritalStatus,
      nic: dto.nic ?? existing.nic,
      phone: dto.phone ?? existing.phone,
      personalEmail: dto.personalEmail
        ? dto.personalEmail.toLowerCase()
        : existing.personalEmail,
      address: dto.address ?? existing.address,
      permanentAddress:
        dto.permanentAddress ?? dto.address ?? existing.permanentAddress,
      temporaryAddress: dto.temporaryAddress ?? existing.temporaryAddress,
      passportNumber: dto.passportNumber ?? existing.passportNumber,
      landline: dto.landline ?? existing.landline,
      personalMobile2: dto.personalMobile2 ?? existing.personalMobile2,
      emergencyContactName:
        dto.emergencyContactName ?? existing.emergencyContactName,
      emergencyContactRelationship:
        dto.emergencyContactRelationship ??
        existing.emergencyContactRelationship,
      emergencyContactPhone:
        dto.emergencyContactPhone ?? existing.emergencyContactPhone,
      emergencyContactAddress:
        dto.emergencyContactAddress ?? existing.emergencyContactAddress,
      bankName: dto.bankName ?? existing.bankName,
      bankAccountNumber: dto.bankAccountNumber ?? existing.bankAccountNumber,
      bankBranch: dto.bankBranch ?? existing.bankBranch,
      medicalConditions: dto.medicalConditions ?? existing.medicalConditions,
      allergies: dto.allergies ?? existing.allergies,
      doctorName: dto.doctorName ?? existing.doctorName,
      doctorPhone: dto.doctorPhone ?? existing.doctorPhone,
    };

    const updated = await this.prisma.onboardingCandidate.update({
      where: { id: candidate.id },
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        fullName: dto.fullName.trim(),
        dateOfBirth: this.toDateOnly(dto.dateOfBirth),
        ...(nextProfile.personalEmail
          ? { expectedEmail: nextProfile.personalEmail }
          : {}),
        profileData: nextProfile,
      },
    });
    return this.buildPublicInvite(updated);
  }

  async addPublicDocument(token: string, dto: PublicOnboardingDocumentDto) {
    const candidate = await this.requireOpenToken(token);
    const settings = await this.settings.getUploadLimits();
    const normalizedFileUrl =
      dto.kind === OnboardingDocumentKind.CV
        ? withDocumentDataUrlMime(dto.fileUrl, dto.fileName)
        : dto.fileUrl;
    await assertOnboardingFile({
      kind: dto.kind === OnboardingDocumentKind.CV ? 'cv' : 'scan',
      fileName: dto.fileName,
      dataUrl: normalizedFileUrl,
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
        fileUrl: normalizedFileUrl,
        fileName: dto.fileName.trim(),
      },
    });
    return this.buildPublicInvite(candidate, settings.maxDocumentSizeMB);
  }

  async removePublicDocument(token: string, documentId: string) {
    const candidate = await this.requireOpenToken(token);
    const existing = await this.prisma.onboardingDocument.findFirst({
      where: { id: documentId, candidateId: candidate.id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Document not found');
    await this.prisma.onboardingDocument.delete({ where: { id: documentId } });
    return this.buildPublicInvite(candidate);
  }

  async completePublic(token: string) {
    const candidate = await this.requireOpenToken(token);
    const profile = this.readProfileData(candidate.profileData);
    if (
      !candidate.firstName ||
      !candidate.lastName ||
      !candidate.fullName ||
      !candidate.dateOfBirth
    ) {
      throw new BadRequestException('Save your name and date of birth first');
    }
    const missingDetails: string[] = [];
    if (!profile.nic) missingDetails.push('NIC');
    if (!profile.phone) missingDetails.push('Phone number');
    if (!profile.personalEmail && !candidate.expectedEmail)
      missingDetails.push('Personal email');
    if (!profile.address) missingDetails.push('Address');
    if (!profile.emergencyContactName)
      missingDetails.push('Emergency contact name');
    if (!profile.emergencyContactRelationship)
      missingDetails.push('Emergency contact relationship');
    if (!profile.emergencyContactPhone)
      missingDetails.push('Emergency contact phone');
    if (missingDetails.length > 0) {
      throw new BadRequestException(
        `Missing required profile details: ${missingDetails.join(', ')}`,
      );
    }
    await this.assertComplete(candidate.id);

    const updated = await this.prisma.onboardingCandidate.update({
      where: { id: candidate.id },
      data: {
        status: OnboardingStatus.SUBMITTED,
        submittedAt: candidate.submittedAt ?? new Date(),
      },
    });

    const name = this.candidateName(updated);
    const recipients = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.HR, Role.DI] },
        isSystemAdmin: true,
      },
      select: { id: true, role: true },
    });
    if (recipients.length > 0) {
      await this.notifications.createMany(
        recipients.map((user) => ({
          userId: user.id,
          type: NotificationType.ONBOARDING_SUBMITTED,
          title:
            user.role === Role.HR
              ? 'Onboarding submission completed'
              : 'Upcoming employee submitted',
          message:
            user.role === Role.HR
              ? `${name} completed the onboarding form and uploaded documents. Ready for HR review.`
              : `${name} submitted onboarding details. IT assets can be prepared.`,
          onboardingCandidateId: updated.id,
        })),
      );
    }

    return this.buildPublicInvite(updated);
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
    await this.prisma.$transaction(async (tx) => {
      await tx.onboardingAssetHold.update({
        where: { id: hold.id },
        data: { releasedAt: new Date() },
      });
      const [stillAssigned, stillHeld] = await Promise.all([
        tx.assetAssignment.findFirst({
          where: { assetId: hold.assetId, returnedAt: null },
          select: { id: true },
        }),
        tx.onboardingAssetHold.findFirst({
          where: {
            assetId: hold.assetId,
            releasedAt: null,
            convertedAt: null,
          },
          select: { id: true },
        }),
      ]);
      if (
        !stillAssigned &&
        !stillHeld &&
        hold.asset.status !== AssetStatus.UNDER_REPAIR &&
        hold.asset.status !== AssetStatus.RETIRED
      ) {
        await tx.asset.update({
          where: { id: hold.assetId },
          data: { status: AssetStatus.AVAILABLE },
        });
      }
      await tx.assetMovement.create({
        data: {
          assetId: hold.assetId,
          type: AssetMovementType.RETURNED,
          description: `Released onboarding hold for ${hold.asset.assetCode}`,
          actorId: actorUserId,
        },
      });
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
      select: { id: true, role: true, status: true, departmentId: true },
    });
    if (
      !user ||
      user.role !== actorRole ||
      user.status === EmploymentStatus.RESIGNED ||
      user.status === EmploymentStatus.TERMINATED ||
      user.status === EmploymentStatus.DISMISSED
    ) {
      throw new ForbiddenException('Actor does not match this role');
    }
    return user;
  }

  private assertHodCanManageCandidate(
    candidate: { hodUserId: string | null; departmentId: string | null },
    actor: { id: string; role: Role; departmentId: string | null },
  ) {
    if (actor.role === Role.COO) return;
    if (candidate.hodUserId === actor.id) return;
    if (actor.departmentId && candidate.departmentId === actor.departmentId) {
      return;
    }
    throw new ForbiddenException(
      'Only the assigned department HOD or COO can submit requirements for this employee',
    );
  }

  private async resolveDepartmentHodOrCoo(
    departmentId: string,
  ): Promise<string | null> {
    const hodId = await findActiveDepartmentHodId(this.prisma, departmentId);
    if (hodId) return hodId;
    const coo = await this.prisma.user.findFirst({
      where: {
        role: Role.COO,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return coo?.id ?? null;
  }

  private addDaysToDateKey(dateKey: string, days: number): string {
    const base = new Date(`${dateKey}T00:00:00.000Z`);
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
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
    if (
      candidate.status === OnboardingStatus.INVITED &&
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
    if (candidate.status === OnboardingStatus.SUBMITTED) {
      throw new BadRequestException(
        'Your onboarding application has already been submitted and can no longer be edited.',
      );
    }
    if (candidate.status !== OnboardingStatus.INVITED) {
      throw new BadRequestException('This onboarding form is closed');
    }
    return candidate;
  }

  private readProfileData(
    raw: Prisma.JsonValue | null | undefined,
  ): OnboardingProfileData {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const record = raw as Record<string, unknown>;
    const pick = (key: string) =>
      typeof record[key] === 'string' && record[key].trim()
        ? record[key].trim()
        : undefined;
    const titleRaw = pick('title');
    const genderRaw = pick('gender');
    const maritalRaw = pick('maritalStatus');
    return {
      title:
        titleRaw && Object.values(Title).includes(titleRaw as Title)
          ? (titleRaw as Title)
          : undefined,
      gender:
        genderRaw && Object.values(Gender).includes(genderRaw as Gender)
          ? (genderRaw as Gender)
          : undefined,
      maritalStatus:
        maritalRaw &&
        Object.values(MaritalStatus).includes(maritalRaw as MaritalStatus)
          ? (maritalRaw as MaritalStatus)
          : undefined,
      nic: pick('nic'),
      phone: pick('phone'),
      personalEmail: pick('personalEmail'),
      address: pick('address'),
      permanentAddress: pick('permanentAddress'),
      temporaryAddress: pick('temporaryAddress'),
      passportNumber: pick('passportNumber'),
      landline: pick('landline'),
      personalMobile2: pick('personalMobile2'),
      emergencyContactName: pick('emergencyContactName'),
      emergencyContactRelationship: pick('emergencyContactRelationship'),
      emergencyContactPhone: pick('emergencyContactPhone'),
      emergencyContactAddress: pick('emergencyContactAddress'),
      bankName: pick('bankName'),
      bankAccountNumber: pick('bankAccountNumber'),
      bankBranch: pick('bankBranch'),
      medicalConditions: pick('medicalConditions'),
      allergies: pick('allergies'),
      doctorName: pick('doctorName'),
      doctorPhone: pick('doctorPhone'),
    };
  }

  private readPreparationItems(
    raw: Prisma.JsonValue | null | undefined,
  ): OnboardingPreparationItem[] {
    if (!Array.isArray(raw)) return [];
    const items: OnboardingPreparationItem[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const row = entry as Record<string, unknown>;
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      if (!name) continue;
      const qtyRaw = Number(row.quantity);
      const quantity = Number.isInteger(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
      items.push({
        ...(typeof row.assetId === 'string' && row.assetId.trim()
          ? { assetId: row.assetId.trim() }
          : {}),
        ...(typeof row.assetCode === 'string' && row.assetCode.trim()
          ? { assetCode: row.assetCode.trim() }
          : {}),
        name,
        ...(typeof row.serialNumber === 'string' && row.serialNumber.trim()
          ? { serialNumber: row.serialNumber.trim() }
          : {}),
        quantity,
      });
    }
    return items;
  }

  private readStringList(raw: Prisma.JsonValue | null | undefined): string[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  private isHodSubmissionLate(
    confirmedAt: Date | null,
    submittedAt: Date | null,
  ): boolean {
    if (!confirmedAt) return false;
    const confirmedDay = colomboDateKeyForInstant(confirmedAt);
    const compareDay = submittedAt
      ? colomboDateKeyForInstant(submittedAt)
      : colomboDateKeyForInstant(new Date());
    return compareDay > confirmedDay;
  }

  private progressPercentFor(row: {
    status: OnboardingStatus;
    hodItSubmittedAt: Date | null;
    hodAdminSubmittedAt: Date | null;
    itReadyAt: Date | null;
    adminReadyAt: Date | null;
  }) {
    if (row.status === OnboardingStatus.CANCELLED) return 0;
    if (row.status === OnboardingStatus.ENROLLED) return 100;
    if (row.status === OnboardingStatus.CONFIRMED) {
      if (row.itReadyAt && row.adminReadyAt) return 85;
      if (row.itReadyAt) return 70;
      if (row.hodItSubmittedAt && row.hodAdminSubmittedAt) return 50;
      if (row.hodItSubmittedAt || row.hodAdminSubmittedAt) return 42;
      return 35;
    }
    if (row.status === OnboardingStatus.SUBMITTED) return 20;
    return 10;
  }

  private serializeList(
    row: Prisma.OnboardingCandidateGetPayload<{
      select: typeof listSelect & {
        assetHolds: { select: typeof holdSelect };
      };
    }> & {
      _count?: { documents: number };
      documents?: Array<{
        id: string;
        kind: OnboardingDocumentKind;
        fileName: string;
        createdAt: Date;
      }>;
    },
    includeToken = false,
  ) {
    const documents = row.documents ?? [];
    const documentCount = row._count?.documents ?? documents.length;
    return {
      id: row.id,
      token: includeToken ? row.token : undefined,
      status: row.status,
      expectedName: row.expectedName,
      expectedEmail: row.expectedEmail,
      joiningDate: this.dateOnly(row.joiningDate),
      employeeId: row.employeeId,
      departmentId: row.departmentId,
      department: row.department,
      designation: row.designation,
      hodUserId: row.hodUserId,
      hodUser: row.hodUser,
      hodItRequestedItems: this.readStringList(row.hodItRequestedItems),
      hodItSubmittedAt: row.hodItSubmittedAt,
      hodAdminRequestedItems: this.readStringList(row.hodAdminRequestedItems),
      hodAdminSubmittedAt: row.hodAdminSubmittedAt,
      hodItLate: this.isHodSubmissionLate(
        row.confirmedAt,
        row.hodItSubmittedAt,
      ),
      hodAdminLate: this.isHodSubmissionLate(
        row.confirmedAt,
        row.hodAdminSubmittedAt,
      ),
      notes: row.notes,
      firstName: row.firstName,
      lastName: row.lastName,
      fullName: row.fullName,
      dateOfBirth: row.dateOfBirth ? this.dateOnly(row.dateOfBirth) : null,
      profileData: this.readProfileData(row.profileData),
      scotEmail: row.scotEmail,
      itReadyAt: row.itReadyAt,
      itReadyBy: row.itReadyBy,
      itPreparationItems: this.readPreparationItems(row.itPreparationItems),
      adminReadyAt: row.adminReadyAt,
      adminReadyBy: row.adminReadyBy,
      adminPreparationItems: this.readPreparationItems(
        row.adminPreparationItems,
      ),
      progressPercent: this.progressPercentFor(row),
      submittedAt: row.submittedAt,
      confirmedAt: row.confirmedAt,
      enrolledAt: row.enrolledAt,
      cancelledAt: row.cancelledAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      enrolledUserId: row.enrolledUserId,
      createdBy: row.createdBy,
      enrolledUser: row.enrolledUser,
      documentCount,
      documents,
      assetHolds: row.assetHolds.filter((hold) => !hold.releasedAt),
      displayName: this.candidateName(row),
    };
  }

  private serializeDetail(
    row: Prisma.OnboardingCandidateGetPayload<{
      select: typeof detailSelect;
    }>,
    includeToken: boolean,
  ) {
    return {
      ...this.serializeList(row),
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
