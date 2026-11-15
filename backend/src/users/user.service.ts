import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmploymentStatus, Prisma, Role, StaffType } from '@prisma/client';
import { assertUpload } from '../files/file-policy';
import { buildLeaveBalanceCreates } from '../hr/leave-entitlement';
import { buildDefaultWorkSchedules } from '../hr/work-schedule.util';
import { LeaveService } from '../leave/leave.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateUserDto } from './dto/create-user.dto';
import {
  ChildDto,
  EmployeePersonalInfoDto,
  SecondaryRoleDto,
  SpouseDto,
} from './dto/employee-extended.dto';
import { FindUsersQueryDto } from './dto/find-users-query.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';

/** Create / update / soft-delete staff — HR and DI only. Admin may still list/view. */
const STAFF_MANAGE_ROLES = new Set<Role>([Role.HR, Role.DI]);

const listSelect = {
  id: true,
  email: true,
  employeeId: true,
  title: true,
  firstName: true,
  lastName: true,
  fullName: true,
  phone: true,
  role: true,
  staffType: true,
  status: true,
  departmentId: true,
  joinedAt: true,
  designation: true,
  createdAt: true,
  updatedAt: true,
  profileImageUrl: true,
  department: {
    select: { id: true, name: true, code: true },
  },
} satisfies Prisma.UserSelect;

const detailSelect = {
  ...listSelect,
  personalEmail: true,
  nic: true,
  dateOfBirth: true,
  maritalStatus: true,
  gender: true,
  address: true,
  emergencyContactName: true,
  emergencyContactRelationship: true,
  emergencyContactPhone: true,
  emergencyContactAddress: true,
  probationEndDate: true,
  epfName: true,
  resignedAt: true,
  designation: true,
  supervisorId: true,
  shiftId: true,
  bio: true,
  bannerImageUrl: true,
  cvUrl: true,
  cvFileName: true,
  personalInfo: true,
  spouse: true,
  children: {
    orderBy: { order: 'asc' as const },
  },
  secondaryRoles: {
    orderBy: { createdAt: 'asc' as const },
  },
  supervisor: {
    select: { id: true, fullName: true, email: true, employeeId: true },
  },
  shift: {
    select: { id: true, name: true, startTime: true, endTime: true },
  },
  workSchedules: {
    select: {
      id: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      isWorking: true,
    },
    orderBy: { dayOfWeek: 'asc' },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly leave: LeaveService,
  ) {}

  async create(dto: CreateUserDto) {
    this.assertAdmin(dto.actorRole);
    await this.assertUniqueEmail(dto.email);
    await this.assertUniqueCoo(dto.role);
    if (dto.employeeId) {
      await this.assertUniqueEmployeeId(dto.employeeId);
    }
    await this.assertRelatedRecords(dto);
    await this.assertProfileFiles(dto);

    let supervisorId = dto.supervisorId;
    if (!supervisorId && dto.role === Role.HOD) {
      supervisorId = (await this.findActiveCooId()) ?? undefined;
    }
    const createDto: CreateUserDto = {
      ...dto,
      employeeId: dto.employeeId?.trim() || (await this.nextEmployeeId()),
      supervisorId,
    };

    try {
      const created = await this.prisma.user.create({
        data: this.toCreateData(createDto),
        select: detailSelect,
      });

      if (created.role === Role.COO) {
        await this.assignCooAsHodSupervisor(created.id);
      }

      return created;
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  /** Next numeric Staff ID (highest existing digits + 1, or 1 if none). */
  async peekNextEmployeeId() {
    return { employeeId: await this.nextEmployeeId() };
  }

  async findAll(filters?: FindUsersQueryDto) {
    const where: Prisma.UserWhereInput = {};

    if (filters?.departmentId) {
      where.departmentId = filters.departmentId;
    }

    if (filters?.role) {
      where.role = filters.role;
    }

    if (filters?.search) {
      const search = filters.search.trim();
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { fullName: { contains: search, mode: 'insensitive' } },
        { employeeId: { contains: search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.user.findMany({
      where,
      select: listSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: detailSelect,
    });

    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }

    return user;
  }

  async findByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: detailSelect,
    });

    if (!user) {
      throw new NotFoundException(`User ${email} not found`);
    }

    return user;
  }

  async updateProfile(id: string, dto: UpdateProfileDto) {
    await this.findOne(id);
    await this.assertProfileFiles(dto);

    const data: Prisma.UserUpdateInput = {};
    if (dto.bio !== undefined) data.bio = dto.bio.trim() || null;
    if (dto.profileImageUrl !== undefined) {
      data.profileImageUrl = dto.profileImageUrl.trim() || null;
    }
    if (dto.bannerImageUrl !== undefined) {
      data.bannerImageUrl = dto.bannerImageUrl.trim() || null;
    }
    if (dto.cvUrl !== undefined) data.cvUrl = dto.cvUrl.trim() || null;
    if (dto.cvFileName !== undefined) {
      data.cvFileName = dto.cvFileName.trim() || null;
    }

    return this.prisma.user.update({
      where: { id },
      data,
      select: detailSelect,
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    this.assertAdmin(dto.actorRole);
    const existing = await this.findOne(id);

    if (dto.email && dto.email !== existing.email) {
      await this.assertUniqueEmail(dto.email, id);
    }

    if (dto.employeeId && dto.employeeId !== existing.employeeId) {
      await this.assertUniqueEmployeeId(dto.employeeId, id);
    }

    const updateDto: UpdateUserDto = { ...dto };

    const nextRole = updateDto.role ?? existing.role;
    if (nextRole === Role.COO && existing.role !== Role.COO) {
      await this.assertUniqueCoo(Role.COO, id);
    }

    await this.assertRelatedRecords(updateDto, id);
    await this.assertProfileFiles(updateDto);

    if (
      nextRole === Role.HOD &&
      updateDto.supervisorId === undefined &&
      !existing.supervisorId
    ) {
      const cooId = await this.findActiveCooId();
      if (cooId) updateDto.supervisorId = cooId;
    }

    try {
      const updated = await this.prisma.user.update({
        where: { id },
        data: this.toUpdateData(updateDto, existing),
        select: detailSelect,
      });

      if (updateDto.staffType && updateDto.staffType !== existing.staffType) {
        await this.syncWorkSchedules(id, updateDto.staffType);
      }

      if (
        updateDto.joinedAt !== undefined ||
        updateDto.gender !== undefined ||
        updateDto.maritalStatus !== undefined
      ) {
        await this.leave.syncEntitlements(id, updated.joinedAt, undefined, undefined, {
          gender: updated.gender,
          maritalStatus: updated.maritalStatus,
        });
      }

      if (updated.role === Role.COO && existing.role !== Role.COO) {
        await this.assignCooAsHodSupervisor(updated.id);
      }

      return this.findOne(id);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string, actorRole?: Role) {
    this.assertStaffManager(actorRole);
    await this.findOne(id);

    return this.prisma.user.update({
      where: { id },
      data: { status: EmploymentStatus.RESIGNED },
      select: listSelect,
    });
  }

  private toCreateData(dto: CreateUserDto): Prisma.UserCreateInput {
    const fullName =
      dto.fullName?.trim() || `${dto.firstName.trim()} ${dto.lastName.trim()}`;
    const staffType = dto.staffType ?? StaffType.NON_ACADEMIC;
    const joinedAt = this.toDate(dto.joinedAt) ?? new Date();
    const year = new Date().getFullYear();

    return {
      email: dto.email.trim().toLowerCase(),
      personalEmail: dto.personalEmail?.trim().toLowerCase(),
      employeeId: dto.employeeId?.trim(),
      title: dto.title,
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      fullName,
      nic: dto.nic?.trim(),
      dateOfBirth: this.toDate(dto.dateOfBirth),
      maritalStatus: dto.maritalStatus,
      gender: dto.gender,
      phone: dto.phone?.trim(),
      address: dto.address?.trim(),
      emergencyContactName: dto.emergencyContactName?.trim(),
      emergencyContactRelationship: dto.emergencyContactRelationship?.trim(),
      emergencyContactPhone: dto.emergencyContactPhone?.trim(),
      emergencyContactAddress: dto.emergencyContactAddress?.trim(),
      role: dto.role,
      staffType,
      status: dto.status,
      joinedAt,
      probationEndDate: this.toDate(dto.probationEndDate),
      epfName: dto.epfName?.trim() || null,
      resignedAt: this.toDate(dto.resignedAt),
      designation: dto.designation?.trim() || null,
      cvUrl: dto.cvUrl?.trim(),
      cvFileName: dto.cvFileName?.trim(),
      bio: dto.bio?.trim(),
      profileImageUrl: dto.profileImageUrl?.trim(),
      bannerImageUrl: dto.bannerImageUrl?.trim(),
      department: dto.departmentId
        ? { connect: { id: dto.departmentId } }
        : undefined,
      supervisor: dto.supervisorId
        ? { connect: { id: dto.supervisorId } }
        : undefined,
      shift: dto.shiftId ? { connect: { id: dto.shiftId } } : undefined,
      personalInfo: this.toPersonalInfoCreate(dto.personalInfo),
      spouse: this.toSpouseCreate(dto.spouse),
      children: this.toChildrenCreate(dto.children),
      secondaryRoles: this.toSecondaryRolesCreate(dto.secondaryRoles),
      workSchedules: { create: buildDefaultWorkSchedules(staffType) },
      leaveBalances: {
        create: buildLeaveBalanceCreates(joinedAt, year, new Date(), {
          gender: dto.gender,
          maritalStatus: dto.maritalStatus,
        }),
      },
      compOffBalances: { create: { year, earnedDays: 0, usedDays: 0 } },
    };
  }

  private toUpdateData(
    dto: UpdateUserDto,
    existing: { firstName: string; lastName: string; fullName: string },
  ): Prisma.UserUpdateInput {
    const firstName = dto.firstName?.trim() ?? existing.firstName;
    const lastName = dto.lastName?.trim() ?? existing.lastName;
    const fullName = dto.fullName?.trim()
      ? dto.fullName.trim()
      : dto.firstName || dto.lastName
        ? `${firstName} ${lastName}`
        : undefined;

    const data: Prisma.UserUpdateInput = {};

    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.personalEmail !== undefined) {
      data.personalEmail = dto.personalEmail.trim().toLowerCase();
    }
    if (dto.employeeId !== undefined) data.employeeId = dto.employeeId.trim();
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.firstName !== undefined) data.firstName = firstName;
    if (dto.lastName !== undefined) data.lastName = lastName;
    if (fullName !== undefined) data.fullName = fullName;
    if (dto.nic !== undefined) data.nic = dto.nic.trim();
    if (dto.dateOfBirth !== undefined) data.dateOfBirth = this.toDate(dto.dateOfBirth);
    if (dto.maritalStatus !== undefined) data.maritalStatus = dto.maritalStatus;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.address !== undefined) data.address = dto.address.trim();
    if (dto.emergencyContactName !== undefined) {
      data.emergencyContactName = dto.emergencyContactName.trim();
    }
    if (dto.emergencyContactRelationship !== undefined) {
      data.emergencyContactRelationship = dto.emergencyContactRelationship.trim();
    }
    if (dto.emergencyContactPhone !== undefined) {
      data.emergencyContactPhone = dto.emergencyContactPhone.trim();
    }
    if (dto.emergencyContactAddress !== undefined) {
      data.emergencyContactAddress = dto.emergencyContactAddress.trim();
    }
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.staffType !== undefined) data.staffType = dto.staffType;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.joinedAt !== undefined) data.joinedAt = this.toDate(dto.joinedAt);
    if (dto.probationEndDate !== undefined) {
      data.probationEndDate = this.toDate(dto.probationEndDate);
    }
    if (dto.epfName !== undefined) data.epfName = dto.epfName.trim() || null;
    if (dto.resignedAt !== undefined) data.resignedAt = this.toDate(dto.resignedAt);
    if (dto.designation !== undefined) {
      data.designation = dto.designation.trim() || null;
    }
    if (dto.personalInfo !== undefined) {
      data.personalInfo = this.toPersonalInfoUpsert(dto.personalInfo);
    }
    if (dto.spouse !== undefined) {
      data.spouse = this.toSpouseUpsert(dto.spouse);
    }
    if (dto.children !== undefined) {
      data.children = {
        deleteMany: {},
        ...(this.toChildrenCreate(dto.children) ?? {}),
      };
    }
    if (dto.secondaryRoles !== undefined) {
      data.secondaryRoles = {
        deleteMany: {},
        ...(this.toSecondaryRolesCreate(dto.secondaryRoles) ?? {}),
      };
    }
    if (dto.cvUrl !== undefined) data.cvUrl = dto.cvUrl.trim() || null;
    if (dto.cvFileName !== undefined) data.cvFileName = dto.cvFileName.trim() || null;
    if (dto.bio !== undefined) data.bio = dto.bio.trim() || null;
    if (dto.profileImageUrl !== undefined) {
      data.profileImageUrl = dto.profileImageUrl.trim() || null;
    }
    if (dto.bannerImageUrl !== undefined) {
      data.bannerImageUrl = dto.bannerImageUrl.trim() || null;
    }
    if (dto.departmentId !== undefined) {
      data.department = dto.departmentId
        ? { connect: { id: dto.departmentId } }
        : { disconnect: true };
    }
    if (dto.supervisorId !== undefined) {
      data.supervisor = dto.supervisorId
        ? { connect: { id: dto.supervisorId } }
        : { disconnect: true };
    }
    if (dto.shiftId !== undefined) {
      data.shift = dto.shiftId
        ? { connect: { id: dto.shiftId } }
        : { disconnect: true };
    }

    return data;
  }

  private async syncWorkSchedules(userId: string, staffType: StaffType) {
    const schedules = buildDefaultWorkSchedules(staffType);
    for (const schedule of schedules) {
      await this.prisma.workSchedule.upsert({
        where: { userId_dayOfWeek: { userId, dayOfWeek: schedule.dayOfWeek } },
        update: {
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          isWorking: schedule.isWorking,
        },
        create: { userId, ...schedule },
      });
    }
  }

  private assertAdmin(actorRole?: Role) {
    this.assertStaffManager(actorRole);
  }

  private assertStaffManager(actorRole?: Role) {
    if (!actorRole || !STAFF_MANAGE_ROLES.has(actorRole)) {
      throw new ForbiddenException(
        'Only HR and DI can manage staff records',
      );
    }
  }

  private async assertProfileFiles(dto: {
    profileImageUrl?: string;
    bannerImageUrl?: string;
    cvUrl?: string;
    cvFileName?: string;
  }) {
    const limits = await this.settings.get();
    if (dto.profileImageUrl) {
      assertUpload({
        kind: 'photo',
        fileName: 'photo.jpg',
        dataUrl: dto.profileImageUrl,
        maxSizeMB: limits.maxPhotoSizeMB,
      });
    }
    if (dto.bannerImageUrl) {
      assertUpload({
        kind: 'photo',
        fileName: 'banner.jpg',
        dataUrl: dto.bannerImageUrl,
        maxSizeMB: limits.maxPhotoSizeMB,
      });
    }
    if (dto.cvUrl || dto.cvFileName) {
      assertUpload({
        kind: 'document',
        fileName: dto.cvFileName,
        dataUrl: dto.cvUrl,
        maxSizeMB: limits.maxDocumentSizeMB,
      });
    }
  }

  private async assertUniqueEmail(email: string, excludeId?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException('A user with this email already exists');
    }
  }

  private async assertUniqueEmployeeId(employeeId: string, excludeId?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { employeeId: employeeId.trim() },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException('A user with this employee ID already exists');
    }
  }

  /** Campus allows only one active COO. */
  private async assertUniqueCoo(role?: Role, excludeId?: string) {
    if (role !== Role.COO) return;
    const existing = await this.prisma.user.findFirst({
      where: {
        role: Role.COO,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        status: {
          in: [
            EmploymentStatus.PERMANENT,
            EmploymentStatus.PROBATION,
            EmploymentStatus.CONTRACT,
            EmploymentStatus.ACTIVE,
            EmploymentStatus.ON_LEAVE,
          ],
        },
      },
      select: { id: true, fullName: true },
    });
    if (existing) {
      throw new ConflictException(
        `Only one COO can exist (${existing.fullName} already holds the role)`,
      );
    }
  }

  private async findActiveCooId() {
    const coo = await this.prisma.user.findFirst({
      where: {
        role: Role.COO,
        status: {
          in: [
            EmploymentStatus.PERMANENT,
            EmploymentStatus.PROBATION,
            EmploymentStatus.CONTRACT,
            EmploymentStatus.ACTIVE,
            EmploymentStatus.ON_LEAVE,
          ],
        },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return coo?.id ?? null;
  }

  /** COO is the boss of all HODs — link HODs that have no supervisor yet. */
  private async assignCooAsHodSupervisor(cooId: string) {
    await this.prisma.user.updateMany({
      where: {
        role: Role.HOD,
        id: { not: cooId },
        OR: [{ supervisorId: null }, { supervisorId: { not: cooId } }],
      },
      data: { supervisorId: cooId },
    });
  }

  /**
   * Next Staff ID = MAX(numeric employeeId) + 1 (gaps ignored).
   * Pure-digit IDs only; non-numeric values are skipped.
   */
  private async nextEmployeeId() {
    const rows = await this.prisma.$queryRaw<Array<{ max: bigint | number | null }>>`
      SELECT MAX(CAST("employeeId" AS INTEGER)) AS max
      FROM users
      WHERE "employeeId" IS NOT NULL
        AND "employeeId" ~ '^[0-9]+$'
    `;
    const raw = rows[0]?.max;
    const max = raw == null ? 0 : Number(raw);
    return String((Number.isFinite(max) ? max : 0) + 1);
  }

  private async assertRelatedRecords(
    dto: Pick<CreateUserDto, 'departmentId' | 'supervisorId' | 'shiftId'>,
    currentUserId?: string,
  ) {
    if (dto.departmentId) {
      const department = await this.prisma.department.findUnique({
        where: { id: dto.departmentId },
        select: { id: true },
      });
      if (!department) {
        throw new BadRequestException('Department not found');
      }
    }

    if (dto.supervisorId) {
      if (currentUserId && dto.supervisorId === currentUserId) {
        throw new BadRequestException('A user cannot supervise themselves');
      }
      const supervisor = await this.prisma.user.findUnique({
        where: { id: dto.supervisorId },
        select: { id: true },
      });
      if (!supervisor) {
        throw new BadRequestException('Supervisor not found');
      }
    }

    if (dto.shiftId) {
      const shift = await this.prisma.shift.findUnique({
        where: { id: dto.shiftId },
        select: { id: true },
      });
      if (!shift) {
        throw new BadRequestException('Shift not found');
      }
    }
  }

  private emptyToNull(value?: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }

  private hasAnyString(values: Array<string | undefined | null>): boolean {
    return values.some((value) => Boolean(value?.trim()));
  }

  private personalInfoData(dto: EmployeePersonalInfoDto) {
    return {
      passportNumber: this.emptyToNull(dto.passportNumber),
      permanentAddress: this.emptyToNull(dto.permanentAddress),
      temporaryAddress: this.emptyToNull(dto.temporaryAddress),
      landline: this.emptyToNull(dto.landline),
      personalMobile1: this.emptyToNull(dto.personalMobile1),
      personalMobile2: this.emptyToNull(dto.personalMobile2),
      personalEmail: this.emptyToNull(dto.personalEmail)?.toLowerCase() ?? null,
      medicalConditions: this.emptyToNull(dto.medicalConditions),
      allergies: this.emptyToNull(dto.allergies),
      doctorName: this.emptyToNull(dto.doctorName),
      doctorPhone: this.emptyToNull(dto.doctorPhone),
      bankName: this.emptyToNull(dto.bankName),
      bankAccountNumber: this.emptyToNull(dto.bankAccountNumber),
      bankBranch: this.emptyToNull(dto.bankBranch),
    };
  }

  private toPersonalInfoCreate(
    dto?: EmployeePersonalInfoDto,
  ): { create: ReturnType<UserService['personalInfoData']> } | undefined {
    if (!dto) return undefined;
    const data = this.personalInfoData(dto);
    if (!this.hasAnyString(Object.values(data))) return undefined;
    return { create: data };
  }

  private toPersonalInfoUpsert(dto: EmployeePersonalInfoDto): {
    upsert: {
      create: ReturnType<UserService['personalInfoData']>;
      update: ReturnType<UserService['personalInfoData']>;
    };
  } {
    const data = this.personalInfoData(dto);
    return { upsert: { create: data, update: data } };
  }

  private spouseData(dto: SpouseDto) {
    return {
      name: this.emptyToNull(dto.name),
      nic: this.emptyToNull(dto.nic),
      dateOfBirth: this.toDate(dto.dateOfBirth) ?? null,
      workplace: this.emptyToNull(dto.workplace),
      designation: this.emptyToNull(dto.designation),
      workplaceAddress: this.emptyToNull(dto.workplaceAddress),
      mobile: this.emptyToNull(dto.mobile),
      relationship: this.emptyToNull(dto.relationship),
    };
  }

  private toSpouseCreate(
    dto?: SpouseDto,
  ): { create: ReturnType<UserService['spouseData']> } | undefined {
    if (!dto) return undefined;
    const data = this.spouseData(dto);
    if (
      !this.hasAnyString([
        data.name,
        data.nic,
        data.workplace,
        data.designation,
        data.workplaceAddress,
        data.mobile,
        data.relationship,
      ]) &&
      !data.dateOfBirth
    ) {
      return undefined;
    }
    return { create: data };
  }

  private toSpouseUpsert(dto: SpouseDto): {
    upsert: {
      create: ReturnType<UserService['spouseData']>;
      update: ReturnType<UserService['spouseData']>;
    };
  } {
    const data = this.spouseData(dto);
    return { upsert: { create: data, update: data } };
  }

  private toChildrenCreate(
    children?: ChildDto[],
  ): { create: Array<ReturnType<UserService['childData']>> } | undefined {
    if (!children?.length) return undefined;
    const rows = children
      .filter((child) => child.name?.trim())
      .slice(0, 5)
      .map((child, index) => this.childData(child, index + 1));
    if (!rows.length) return undefined;
    return { create: rows };
  }

  private childData(dto: ChildDto, fallbackOrder: number) {
    return {
      name: dto.name.trim(),
      dateOfBirth: this.toDate(dto.dateOfBirth) ?? null,
      gender: dto.gender ?? null,
      order: dto.order ?? fallbackOrder,
    };
  }

  private toSecondaryRolesCreate(
    roles?: SecondaryRoleDto[],
  ): { create: Array<ReturnType<UserService['secondaryRoleData']>> } | undefined {
    if (!roles?.length) return undefined;
    const rows = roles
      .filter((role) => role.role?.trim())
      .slice(0, 3)
      .map((role) => this.secondaryRoleData(role));
    if (!rows.length) return undefined;
    return { create: rows };
  }

  private secondaryRoleData(dto: SecondaryRoleDto) {
    return {
      role: dto.role.trim(),
      effectiveDate: this.toDate(dto.effectiveDate) ?? null,
      endDate: this.toDate(dto.endDate) ?? null,
    };
  }

  private toDate(value?: string): Date | undefined {
    if (!value) {
      return undefined;
    }
    return new Date(value);
  }

  private handlePrismaError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(', ')
        : 'unique field';
      throw new ConflictException(`A user with this ${target} already exists`);
    }

    throw error;
  }
}
