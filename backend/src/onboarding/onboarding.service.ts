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
  Gender,
  MaritalStatus,
  NotificationType,
  OnboardingDocumentKind,
  OnboardingStatus,
  Prisma,
  Role,
  Title,
} from '@prisma/client';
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
  profileData: true,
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
} satisfies Prisma.OnboardingCandidateSelect;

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
      take: 200,
    });
    return rows.map((row) => this.serializeList(row));
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    await this.requireActor(actorUserId, actorRole, [Role.HR, Role.DI]);
    return this.loadDetail(id, actorRole);
  }

  private async loadDetail(id: string, actorRole: Role) {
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
    return this.loadDetail(id, actorRole);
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
    return this.loadDetail(id, actorRole);
  }

  async updateJoiningDate(
    id: string,
    joiningDateRaw: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    await this.requireActor(actorUserId, actorRole, [Role.HR]);
    const candidate = await this.requireCandidate(id);
    if (
      candidate.status === OnboardingStatus.ENROLLED ||
      candidate.status === OnboardingStatus.CANCELLED
    ) {
      throw new BadRequestException(
        'Cannot change the joining date for an enrolled or cancelled record',
      );
    }
    const joiningDate = this.toDateOnly(joiningDateRaw);
    await this.prisma.onboardingCandidate.update({
      where: { id },
      data: { joiningDate },
    });
    return this.loadDetail(id, actorRole);
  }

  async remove(id: string, actorUserId: string, actorRole: Role) {
    await this.requireActor(actorUserId, actorRole, [Role.HR]);
    const candidate = await this.requireCandidate(id);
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
    const todayKey = colomboDateKeyForInstant(new Date());
    const joiningKey = this.dateOnly(candidate.joiningDate);
    if (todayKey !== joiningKey) {
      throw new BadRequestException(
        `Employee can only be enrolled on their joining date (${joiningKey}).`,
      );
    }
    await this.assertComplete(candidate.id);

    const email = dto.email?.trim().toLowerCase();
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
      personalMobile1:
        dto.personalInfo?.personalMobile1?.trim() || mergedPhone,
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
      candidate: await this.loadDetail(id, Role.HR),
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

    return this.loadDetail(id, dto.actorRole);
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
    const [resolvedMaxSize, documents] = await Promise.all([
      maxDocumentSizeMB !== undefined
        ? Promise.resolve(maxDocumentSizeMB)
        : this.settings.get().then((s) => s.maxDocumentSizeMB),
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
      open: candidate.status === OnboardingStatus.INVITED,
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
        profileData: nextProfile as Prisma.InputJsonValue,
      },
    });
    return this.buildPublicInvite(updated);
  }

  async addPublicDocument(token: string, dto: PublicOnboardingDocumentDto) {
    const candidate = await this.requireOpenToken(token);
    const settings = await this.settings.get();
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

  private readProfileData(raw: Prisma.JsonValue | null | undefined): OnboardingProfileData {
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
      profileData: this.readProfileData(row.profileData),
      submittedAt: row.submittedAt,
      confirmedAt: row.confirmedAt,
      enrolledAt: row.enrolledAt,
      cancelledAt: row.cancelledAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      enrolledUserId: row.enrolledUserId,
      createdBy: row.createdBy,
      enrolledUser: row.enrolledUser,
      documentCount: row.documents.length,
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
