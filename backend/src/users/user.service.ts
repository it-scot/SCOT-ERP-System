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
import { buildWorkSchedulesFromShift } from '../hr/work-schedule.util';
import { LeaveService } from '../leave/leave.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { ShiftsService } from '../shifts/shifts.service';
import { CreateUserDto } from './dto/create-user.dto';
import {
  ChildDto,
  EmployeePersonalInfoDto,
  SecondaryRoleDto,
  SpouseDto,
} from './dto/employee-extended.dto';
import { FindUsersQueryDto } from './dto/find-users-query.dto';
import { resolveNameParts } from './name.util';
import {
  parseAndValidateStaffFile,
  type ParsedStaffImportRow,
  type StaffImportRowError,
} from './staff-import.util';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  findActiveDepartmentHodId,
  linkUnassignedStaffToDepartmentHod,
  reportsToDepartmentHod,
  syncAllDepartmentSupervisorLinks,
} from '../common/department-hod';
import {
  INACTIVE_EMPLOYMENT_STATUSES,
  cleanupExitedUsers,
} from '../common/exit-cleanup';
import {
  ACTIVE_EMPLOYMENT_STATUSES,
  isStaffLimitRole,
  roleLimitLabel,
} from '../common/role-limits';
import {
  isSystemAdminEmail,
  isSystemAdminRole,
  SYSTEM_ADMIN_EMAILS,
} from '../common/system-admins';
import { invalidateActorGuardCache } from '../common/guards/internal-access.guard';
import {
  normalizeStaffIdInput,
  staffIdMatchesStatus,
  staffIdStatusMismatchMessage,
  usesTemporaryStaffId,
} from './staff-id.util';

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
  isSystemAdmin: true,
  departmentId: true,
  joinedAt: true,
  resignedAt: true,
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
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeId: true,
    },
  },
  shift: {
    select: {
      id: true,
      name: true,
      startTime: true,
      endTime: true,
      offDays: true,
      staffType: true,
      isActive: true,
    },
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
  employeeDocuments: {
    select: {
      id: true,
      kind: true,
      fileName: true,
      fileUrl: true,
      createdAt: true,
    },
    orderBy: [{ kind: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  onboardingEnrolled: {
    select: {
      id: true,
      joiningDate: true,
      enrolledAt: true,
      scotEmail: true,
      itPreparationItems: true,
      adminPreparationItems: true,
    },
  },
} satisfies Prisma.UserSelect;

/** Lightweight select for HR Excel export — omits heavy base64 images/CVs/documents to prevent OOM. */
const exportSelect = {
  id: true,
  email: true,
  employeeId: true,
  title: true,
  firstName: true,
  lastName: true,
  fullName: true,
  phone: true,
  role: true,
  status: true,
  staffType: true,
  joinedAt: true,
  createdAt: true,
  updatedAt: true,
  department: {
    select: { id: true, name: true, code: true },
  },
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
  personalInfo: true,
  spouse: true,
  children: {
    orderBy: { order: 'asc' as const },
  },
  secondaryRoles: {
    orderBy: { createdAt: 'asc' as const },
  },
  supervisor: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeId: true,
    },
  },
  shift: {
    select: {
      id: true,
      name: true,
      startTime: true,
      endTime: true,
      offDays: true,
      staffType: true,
      isActive: true,
    },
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
    private readonly shifts: ShiftsService,
  ) {}

  async create(dto: CreateUserDto) {
    this.assertAdmin(dto.actorRole);
    if (!dto.fullName?.trim()) {
      throw new BadRequestException('fullName is required');
    }
    if (!dto.designation?.trim()) {
      throw new BadRequestException('designation is required');
    }
    if (!dto.shiftId?.trim()) {
      throw new BadRequestException('Working shift is required');
    }
    this.assertNotSystemAdminStaff(dto.email, dto.role);
    await this.assertUniqueEmail(dto.email);
    await this.settings.assertRoleCapacity(dto.role ?? Role.EMPLOYEE);
    const status = dto.status ?? EmploymentStatus.PERMANENT;
    const temporary = usesTemporaryStaffId(status);
    const employeeId = dto.employeeId
      ? normalizeStaffIdInput(dto.employeeId)
      : undefined;
    if (employeeId) {
      if (!staffIdMatchesStatus(employeeId, status)) {
        throw new BadRequestException(staffIdStatusMismatchMessage(status));
      }
      await this.assertUniqueEmployeeId(employeeId);
    }
    const designation = await this.assertDesignation(dto.designation);
    await this.assertRelatedRecords(
      dto,
      undefined,
      dto.staffType ?? StaffType.NON_ACADEMIC,
    );
    await this.assertProfileFiles(dto);

    let supervisorId = dto.supervisorId ?? undefined;
    if (!supervisorId) {
      supervisorId =
        (await this.resolveDefaultSupervisorId(
          dto.role ?? Role.EMPLOYEE,
          dto.departmentId,
        )) ?? undefined;
    }
    const names = resolveNameParts({
      fullName: dto.fullName,
      firstName: dto.firstName,
      lastName: dto.lastName,
    });
    const createDto: CreateUserDto = {
      ...dto,
      designation,
      fullName: names.fullName,
      firstName: names.firstName ?? undefined,
      lastName: names.lastName ?? undefined,
      // Blank ID: temporary statuses get T#; exited/permanent get numeric.
      employeeId: employeeId || (await this.nextEmployeeId(temporary)),
      supervisorId,
    };

    try {
      const shift = await this.prisma.shift.findUnique({
        where: { id: createDto.shiftId },
        select: { startTime: true, endTime: true, offDays: true },
      });
      if (!shift) throw new BadRequestException('Shift not found');

      const created = await this.prisma.user.create({
        data: this.toCreateData(createDto, buildWorkSchedulesFromShift(shift)),
        select: detailSelect,
      });

      if (created.role === Role.COO) {
        await this.assignCooAsHodSupervisor(created.id);
      }
      if (created.role === Role.HOD && created.departmentId && created.id) {
        await linkUnassignedStaffToDepartmentHod(
          this.prisma,
          created.departmentId,
          created.id,
        );
      }

      return created;
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  /** Next Staff ID for the given employment status (numeric or T#). */
  async peekNextEmployeeId(status?: EmploymentStatus) {
    const temporary = status ? usesTemporaryStaffId(status) : false;
    return { employeeId: await this.nextEmployeeId(temporary) };
  }

  /** Whether a Staff ID is free (case-insensitive). Optionally exclude one user on edit. */
  async checkEmployeeIdAvailable(employeeId: string, excludeUserId?: string) {
    const normalized = normalizeStaffIdInput(employeeId);
    if (!normalized) {
      throw new BadRequestException('Staff ID is required');
    }
    const existing = await this.prisma.user.findFirst({
      where: { employeeId: { equals: normalized, mode: 'insensitive' } },
      select: { id: true },
    });
    const available =
      !existing || (Boolean(excludeUserId) && existing.id === excludeUserId);
    return {
      employeeId: normalized,
      available,
      message: available
        ? undefined
        : 'A user with this employee ID already exists',
    };
  }

  /**
   * CSV/XLSX staff import — validates every row first; rejects the whole batch on any error.
   * Creates new users only (existing emails / Staff IDs fail validation).
   */
  async importFromFile(buffer: Buffer, filename: string, actorRole?: Role) {
    this.assertAdmin(actorRole);

    const [departments, designations, existingUsers] = await Promise.all([
      this.prisma.department.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
      }),
      this.prisma.designation.findMany({
        where: { isActive: true },
        select: { name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        select: { id: true, email: true, employeeId: true },
      }),
    ]);

    const departmentIdByName = new Map(
      departments.map((d) => [d.name.trim().toLowerCase(), d.id]),
    );
    const existingEmails = new Set(
      existingUsers.map((u) => u.email.trim().toLowerCase()),
    );
    const existingEmployeeIds = new Set(
      existingUsers
        .map((u) => u.employeeId?.trim().toUpperCase())
        .filter((id): id is string => Boolean(id)),
    );
    /** Staff ID → user CUID (grows as import rows are created). */
    const userIdByStaffId = new Map<string, string>(
      existingUsers
        .filter((u) => u.employeeId)
        .map((u) => [u.employeeId!.trim().toUpperCase(), u.id]),
    );

    const { rows, errors } = await parseAndValidateStaffFile(buffer, filename, {
      departmentNames: departments.map((d) => d.name),
      designationNames: designations.map((d) => d.name),
      existingEmails,
      existingEmployeeIds,
      reservedEmails: [...SYSTEM_ADMIN_EMAILS],
    });

    if (errors.length > 0) {
      throw new BadRequestException({
        message: 'Import validation failed',
        errors,
      });
    }

    if (rows.length === 0) {
      throw new BadRequestException({
        message: 'Import validation failed',
        errors: [
          {
            row: 0,
            message: 'No rows to import',
          } satisfies StaffImportRowError,
        ],
      });
    }

    const roleLimitErrors = await this.validateImportRoleLimits(rows);
    if (roleLimitErrors.length > 0) {
      throw new BadRequestException({
        message: 'Import validation failed',
        errors: roleLimitErrors,
      });
    }

    let nextNumeric = Number(await this.nextEmployeeId(false));
    const nextTempRaw = await this.nextEmployeeId(true);
    let nextTemporary = Number(nextTempRaw.replace(/^T/i, '')) || 1;
    const prepared: Array<
      ParsedStaffImportRow & { employeeId: string; departmentId: string }
    > = [];

    for (const row of rows) {
      const departmentId = departmentIdByName.get(
        row.department.trim().toLowerCase(),
      );
      if (!departmentId) {
        throw new BadRequestException({
          message: 'Import validation failed',
          errors: [
            {
              row: row.row,
              field: 'department',
              message: `Unknown department: ${row.department}`,
            } satisfies StaffImportRowError,
          ],
        });
      }

      const temporary = usesTemporaryStaffId(row.status);
      let employeeId = row.employeeId
        ? normalizeStaffIdInput(row.employeeId)
        : undefined;
      if (!employeeId) {
        if (temporary) {
          employeeId = `T${nextTemporary}`;
          nextTemporary += 1;
        } else {
          employeeId = String(nextNumeric);
          nextNumeric += 1;
        }
      } else if (!staffIdMatchesStatus(employeeId, row.status)) {
        throw new BadRequestException({
          message: 'Import validation failed',
          errors: [
            {
              row: row.row,
              field: 'employeeId',
              message: staffIdStatusMismatchMessage(row.status),
            } satisfies StaffImportRowError,
          ],
        });
      }

      prepared.push({ ...row, employeeId, departmentId });
    }

    const activeShifts = await this.prisma.shift.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        startTime: true,
        endTime: true,
        offDays: true,
      },
    });
    const shiftByName = new Map(
      activeShifts.map((shift) => [shift.name.trim().toLowerCase(), shift]),
    );

    const academicShiftId = await this.shifts.defaultShiftIdFor(
      StaffType.ACADEMIC,
    );
    const nonAcademicShiftId = await this.shifts.defaultShiftIdFor(
      StaffType.NON_ACADEMIC,
    );
    const defaultFallback = activeShifts[0];
    const academicShift =
      activeShifts.find((s) => s.id === academicShiftId) ?? defaultFallback;
    const nonAcademicShift =
      activeShifts.find((s) => s.id === nonAcademicShiftId) ?? defaultFallback;
    if (!academicShift || !nonAcademicShift) {
      throw new BadRequestException(
        'No active working shifts are configured. Ask HR to create default shifts before importing staff.',
      );
    }

    const shiftErrors: StaffImportRowError[] = [];
    for (const row of prepared) {
      if (
        row.workingShift &&
        !shiftByName.has(row.workingShift.trim().toLowerCase())
      ) {
        shiftErrors.push({
          row: row.row,
          field: 'workingShift',
          message: `Unknown or inactive working shift: ${row.workingShift}`,
        });
      }
    }
    if (shiftErrors.length > 0) {
      throw new BadRequestException({
        message: 'Import validation failed',
        errors: shiftErrors,
      });
    }

    const created = await this.prisma.$transaction(
      async (tx) => {
        const results = [];
        const pendingSupervisorByUserId: Array<{
          userId: string;
          supervisorStaffId: string;
        }> = [];
        let cooId = (
          await tx.user.findFirst({
            where: {
              role: Role.COO,
              status: { in: ACTIVE_EMPLOYMENT_STATUSES },
            },
            select: { id: true },
            orderBy: { createdAt: 'asc' },
          })
        )?.id;

        for (const row of prepared) {
          // Explicit Supervisor ID from the sheet (Staff ID → CUID).
          // Blank rows get department-HOD auto-link after the batch.
          let supervisorId: string | undefined;
          if (row.supervisorStaffId) {
            supervisorId = userIdByStaffId.get(row.supervisorStaffId);
          } else if (row.role === Role.HOD) {
            supervisorId = cooId;
          }

          const names = resolveNameParts({
            fullName: row.fullName,
            firstName: row.firstName,
            lastName: row.lastName,
          });
          const hasPersonalInfo = Boolean(
            row.passportNumber ||
            row.landline ||
            row.personalMobile ||
            row.permanentAddress ||
            row.temporaryAddress ||
            row.medicalConditions ||
            row.allergies ||
            row.doctorName ||
            row.doctorPhone ||
            row.bankName ||
            row.bankAccountNumber ||
            row.bankBranch ||
            row.personalEmail,
          );
          const hasSpouse = Boolean(
            row.spouseTitle ||
            row.spouseName ||
            row.spouseNic ||
            row.spouseDateOfBirth ||
            row.spouseMobile ||
            row.spouseMobile2 ||
            row.spouseLandline ||
            row.spouseWorkplace ||
            row.spouseDesignation ||
            row.spouseRelationship ||
            row.spouseAddress ||
            row.spouseWorkplaceAddress,
          );
          const matchedShift = row.workingShift
            ? shiftByName.get(row.workingShift.trim().toLowerCase())
            : undefined;
          const resolvedShift =
            matchedShift ??
            (row.staffType === StaffType.ACADEMIC
              ? academicShift
              : nonAcademicShift);
          const shiftId = resolvedShift.id;
          const shiftHours = resolvedShift;
          const dto: CreateUserDto = {
            email: row.email,
            employeeId: row.employeeId,
            title: row.title,
            fullName: names.fullName,
            firstName: names.firstName ?? undefined,
            lastName: names.lastName ?? undefined,
            personalEmail: row.personalEmail,
            phone: row.phone,
            departmentId: row.departmentId,
            role: row.role,
            staffType: row.staffType,
            status: row.status,
            joinedAt: row.dateJoined,
            probationEndDate: row.probationEndDate,
            resignedAt: row.resignedDate,
            designation: row.designation,
            epfName: row.epfName,
            gender: row.gender,
            dateOfBirth: row.dateOfBirth,
            nic: row.nic,
            address: row.address,
            maritalStatus: row.maritalStatus,
            emergencyContactName: row.emergencyContact,
            emergencyContactPhone: row.emergencyPhone,
            emergencyContactRelationship: row.emergencyRelationship,
            supervisorId,
            shiftId,
            actorRole,
            personalInfo: hasPersonalInfo
              ? {
                  passportNumber: row.passportNumber,
                  landline: row.landline,
                  personalMobile2: row.personalMobile,
                  permanentAddress: row.permanentAddress,
                  temporaryAddress: row.temporaryAddress,
                  medicalConditions: row.medicalConditions,
                  allergies: row.allergies,
                  doctorName: row.doctorName,
                  doctorPhone: row.doctorPhone,
                  bankName: row.bankName,
                  bankAccountNumber: row.bankAccountNumber,
                  bankBranch: row.bankBranch,
                  personalEmail: row.personalEmail,
                }
              : undefined,
            spouse: hasSpouse
              ? {
                  title: row.spouseTitle,
                  name: row.spouseName,
                  nic: row.spouseNic,
                  dateOfBirth: row.spouseDateOfBirth,
                  mobile: row.spouseMobile,
                  mobile2: row.spouseMobile2,
                  landline: row.spouseLandline,
                  workplace: row.spouseWorkplace,
                  designation: row.spouseDesignation,
                  relationship: row.spouseRelationship,
                  address: row.spouseAddress,
                  workplaceAddress: row.spouseWorkplaceAddress,
                }
              : undefined,
            children: row.children.length
              ? row.children.map((child) => ({
                  name: child.name,
                  dateOfBirth: child.dateOfBirth,
                  gender: child.gender,
                  order: child.order,
                }))
              : undefined,
            secondaryRoles: row.secondaryRoles.length
              ? row.secondaryRoles.map((role) => ({
                  role: role.role,
                  effectiveDate: role.effectiveDate,
                  endDate: role.endDate,
                }))
              : undefined,
          };

          const user = await tx.user.create({
            data: this.toCreateData(
              dto,
              buildWorkSchedulesFromShift(shiftHours),
            ),
            select: listSelect,
          });
          results.push(user);
          if (user.employeeId) {
            userIdByStaffId.set(user.employeeId.trim().toUpperCase(), user.id);
          }
          if (row.supervisorStaffId && !supervisorId) {
            // Supervisor appears later in this file — link after the batch.
            pendingSupervisorByUserId.push({
              userId: user.id,
              supervisorStaffId: row.supervisorStaffId,
            });
          }

          if (user.role === Role.COO) {
            cooId = user.id;
            await tx.user.updateMany({
              where: {
                role: Role.HOD,
                id: { not: user.id },
                OR: [
                  { supervisorId: null },
                  { supervisorId: { not: user.id } },
                ],
              },
              data: { supervisorId: user.id },
            });
          }
        }

        const supervisorLinks = pendingSupervisorByUserId.flatMap((pending) => {
          const supervisorUserId = userIdByStaffId.get(
            pending.supervisorStaffId,
          );
          if (!supervisorUserId || supervisorUserId === pending.userId)
            return [];
          return [{ userId: pending.userId, supervisorUserId }];
        });
        if (supervisorLinks.length > 0) {
          const values = Prisma.join(
            supervisorLinks.map(
              (link) => Prisma.sql`(${link.userId}, ${link.supervisorUserId})`,
            ),
          );
          await tx.$executeRaw`
          UPDATE "users" AS u
          SET "supervisorId" = data.supervisor_id
          FROM (VALUES ${values}) AS data(user_id, supervisor_id)
          WHERE u.id = data.user_id
        `;
        }

        // Blank Supervisor ID rows: attach to department HOD when still unlinked.
        await syncAllDepartmentSupervisorLinks(tx);
        return results;
      },
      { timeout: 30_000, maxWait: 10_000 },
    );

    return {
      imported: created.length,
      users: created,
    };
  }

  async findAll(filters?: FindUsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      // Staff directory never includes administrator login accounts.
      isSystemAdmin: false,
    };

    if (filters?.departmentId) {
      where.departmentId = filters.departmentId;
    }

    if (filters?.role) {
      where.role = filters.role;
    }

    if (filters?.status) {
      where.status = filters.status;
    } else if (filters?.includeInactive === 'false') {
      where.status = {
        notIn: [
          EmploymentStatus.RESIGNED,
          EmploymentStatus.TERMINATED,
          EmploymentStatus.DISMISSED,
        ],
      };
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

    if (filters?.page !== undefined || filters?.limit !== undefined) {
      const page = Math.max(1, filters.page ?? 1);
      const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
      const [total, items] = await Promise.all([
        this.prisma.user.count({ where }),
        this.prisma.user.findMany({
          where,
          select: listSelect,
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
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

    return this.prisma.user.findMany({
      where,
      select: listSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 500,
    });
  }

  /** Full staff records for Excel export (same fields as staff import). */
  async findAllForExport(filters?: FindUsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      isSystemAdmin: false,
    };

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
      select: exportSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 2500,
    });
  }

  /** Administrator login accounts for the dashboard switcher (not staff). */
  async findSystemAdmins() {
    return this.prisma.user.findMany({
      where: {
        isSystemAdmin: true,
        status: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISMISSED,
          ],
        },
      },
      select: listSelect,
      orderBy: { email: 'asc' },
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
    if (existing.isSystemAdmin) {
      throw new BadRequestException(
        'System administrator accounts cannot be edited as staff',
      );
    }

    if (dto.email && dto.email !== existing.email) {
      this.assertNotSystemAdminStaff(dto.email, dto.role ?? existing.role);
      await this.assertUniqueEmail(dto.email, id);
    }
    if (dto.role) {
      this.assertNotSystemAdminStaff(dto.email ?? existing.email, dto.role);
    }

    const updateDto: UpdateUserDto = { ...dto };

    if (dto.employeeId !== undefined) {
      const nextId = normalizeStaffIdInput(dto.employeeId);
      const nextStatusForId = dto.status ?? existing.status;
      if (!nextId) {
        throw new BadRequestException('Staff ID is required');
      }
      // When the ID itself changes, require it to match the (new) employment status format.
      // Status-only edits keep the existing ID even if formats would disagree.
      if (nextId !== (existing.employeeId ?? '').trim()) {
        if (!staffIdMatchesStatus(nextId, nextStatusForId)) {
          throw new BadRequestException(
            staffIdStatusMismatchMessage(nextStatusForId),
          );
        }
        await this.assertUniqueEmployeeId(nextId, id);
      }
      updateDto.employeeId = nextId;
    }

    if (dto.fullName !== undefined) {
      if (!dto.fullName.trim()) {
        throw new BadRequestException('fullName is required');
      }
      const names = resolveNameParts({
        fullName: dto.fullName,
        firstName: dto.firstName,
        lastName: dto.lastName,
      });
      updateDto.fullName = names.fullName;
      updateDto.firstName = names.firstName ?? undefined;
      updateDto.lastName = names.lastName ?? undefined;
    }

    const nextRole = updateDto.role ?? existing.role;
    const nextStatus = updateDto.status ?? existing.status;
    const becomingActive =
      ACTIVE_EMPLOYMENT_STATUSES.includes(nextStatus) &&
      (!ACTIVE_EMPLOYMENT_STATUSES.includes(existing.status) ||
        nextRole !== existing.role);
    if (becomingActive && isStaffLimitRole(nextRole)) {
      await this.settings.assertRoleCapacity(nextRole, id);
    }

    if (updateDto.designation !== undefined) {
      if (!updateDto.designation.trim()) {
        throw new BadRequestException('designation is required');
      }
      updateDto.designation = await this.assertDesignation(
        updateDto.designation,
      );
    }

    const nextStaffType = updateDto.staffType ?? existing.staffType;
    if (updateDto.shiftId !== undefined && !updateDto.shiftId.trim()) {
      throw new BadRequestException('Working shift is required');
    }
    await this.assertRelatedRecords(updateDto, id, nextStaffType, {
      // Keep an already-assigned disabled shift; new picks must be active.
      allowInactiveShiftId: existing.shiftId ?? undefined,
    });
    if (updateDto.shiftId === undefined && existing.shiftId) {
      // Staff type change must keep a compatible shift (or supply a new one).
      await this.shifts.assertAssignableShift(existing.shiftId, nextStaffType, {
        requireActive: false,
      });
    }
    await this.assertProfileFiles(updateDto);

    const nextDepartmentId =
      updateDto.departmentId !== undefined
        ? updateDto.departmentId
        : existing.departmentId;
    const departmentChanged =
      updateDto.departmentId !== undefined &&
      updateDto.departmentId !== existing.departmentId;
    const roleChanged = nextRole !== existing.role;

    if (dto.supervisorId === null || dto.supervisorId === '') {
      // Cleared in Staff form → fall back to department HOD / COO.
      updateDto.supervisorId =
        (await this.resolveDefaultSupervisorId(
          nextRole,
          nextDepartmentId,
          id,
        )) ?? null;
    } else if (updateDto.supervisorId === undefined) {
      if (
        nextRole === Role.HOD &&
        (existing.role !== Role.HOD || !existing.supervisorId)
      ) {
        const cooId = await this.findActiveCooId();
        if (cooId && cooId !== id) updateDto.supervisorId = cooId;
      } else if (
        reportsToDepartmentHod(nextRole) &&
        (departmentChanged || roleChanged || !existing.supervisorId)
      ) {
        const hodId = await findActiveDepartmentHodId(
          this.prisma,
          nextDepartmentId,
          id,
        );
        updateDto.supervisorId =
          hodId ?? (departmentChanged ? null : undefined);
      }
    }

    const becomingExited =
      INACTIVE_EMPLOYMENT_STATUSES.includes(nextStatus) &&
      !INACTIVE_EMPLOYMENT_STATUSES.includes(existing.status);
    if (
      becomingExited &&
      updateDto.resignedAt === undefined &&
      !existing.resignedAt
    ) {
      updateDto.resignedAt = new Date().toISOString().slice(0, 10);
    }

    try {
      const updated = await this.prisma.user.update({
        where: { id },
        data: this.toUpdateData(updateDto),
        select: detailSelect,
      });
      invalidateActorGuardCache(this.prisma, id);

      // Keep Asset.currentDepartmentId aligned when a staff member changes department
      if (departmentChanged && updated.departmentId) {
        const activeAssignments = await this.prisma.assetAssignment.findMany({
          where: { userId: id, returnedAt: null },
          select: { assetId: true },
        });
        if (activeAssignments.length > 0) {
          await this.prisma.asset.updateMany({
            where: {
              id: { in: activeAssignments.map((a) => a.assetId) },
            },
            data: { currentDepartmentId: updated.departmentId },
          });
        }
      }

      // If an HOD leaves their role or department, reassign their former direct reports
      if (
        existing.role === Role.HOD &&
        existing.departmentId &&
        (updated.role !== Role.HOD || departmentChanged)
      ) {
        const nextDeptHodId = await findActiveDepartmentHodId(
          this.prisma,
          existing.departmentId,
          id,
        );
        await this.prisma.user.updateMany({
          where: {
            supervisorId: id,
            departmentId: existing.departmentId,
            status: { in: ACTIVE_EMPLOYMENT_STATUSES },
          },
          data: { supervisorId: nextDeptHodId ?? null },
        });
      }

      if (becomingExited) {
        await this.prisma.$transaction(async (tx) => {
          await cleanupExitedUsers(
            tx,
            [{ id, departmentId: existing.departmentId }],
            { reason: `Staff status changed to ${nextStatus}` },
          );
        });
      }

      const shiftChanged =
        updateDto.shiftId !== undefined &&
        updateDto.shiftId !== existing.shiftId;
      const staffTypeChanged =
        Boolean(updateDto.staffType) &&
        updateDto.staffType !== existing.staffType;
      // Staff form always sends shiftId — resync so hours/off days match the assigned shift.
      if (shiftChanged || staffTypeChanged || updateDto.shiftId) {
        const shiftId =
          updated.shiftId ?? updateDto.shiftId ?? existing.shiftId;
        if (shiftId) await this.syncWorkSchedulesFromShiftId(id, shiftId);
      }

      if (
        updateDto.joinedAt !== undefined ||
        updateDto.gender !== undefined ||
        updateDto.maritalStatus !== undefined ||
        updateDto.status !== undefined ||
        updateDto.probationEndDate !== undefined
      ) {
        await this.leave.syncEntitlements(
          id,
          updated.joinedAt,
          undefined,
          undefined,
          {
            gender: updated.gender,
            maritalStatus: updated.maritalStatus,
            status: updated.status,
            probationEndDate: updated.probationEndDate,
          },
        );
      }

      if (updated.role === Role.COO && existing.role !== Role.COO) {
        await this.assignCooAsHodSupervisor(updated.id);
      }
      if (
        updated.role === Role.HOD &&
        updated.departmentId &&
        (existing.role !== Role.HOD ||
          existing.departmentId !== updated.departmentId)
      ) {
        await linkUnassignedStaffToDepartmentHod(
          this.prisma,
          updated.departmentId,
          updated.id,
        );
      }

      return this.findOne(id);
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(
    id: string,
    actorRole?: Role,
    status: EmploymentStatus = EmploymentStatus.RESIGNED,
  ) {
    this.assertStaffManager(actorRole);
    const allowedExitStatuses: EmploymentStatus[] = [
      EmploymentStatus.RESIGNED,
      EmploymentStatus.TERMINATED,
      EmploymentStatus.DISMISSED,
    ];
    if (!allowedExitStatuses.includes(status)) {
      throw new BadRequestException(
        'Exit status must be RESIGNED, TERMINATED, or DISMISSED',
      );
    }
    const existing = await this.findOne(id);
    if (existing.isSystemAdmin) {
      throw new BadRequestException(
        'System administrator accounts cannot be deleted as staff',
      );
    }

    const removed = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          status,
          resignedAt: existing.resignedAt ?? new Date(),
        },
        select: listSelect,
      });
      await cleanupExitedUsers(
        tx,
        [{ id, departmentId: existing.departmentId }],
        { reason: `Staff marked ${status}` },
      );
      return updated;
    });
    invalidateActorGuardCache(this.prisma, id);
    return removed;
  }

  /** Restore a soft-deleted staff member (HR / DI). Role limits still apply. */
  async reactivate(
    id: string,
    actorRole?: Role,
    status: EmploymentStatus = EmploymentStatus.PERMANENT,
  ) {
    this.assertStaffManager(actorRole);
    const allowedReactivateStatuses: EmploymentStatus[] = [
      EmploymentStatus.PERMANENT,
      EmploymentStatus.PROBATION,
      EmploymentStatus.CONTRACT,
      EmploymentStatus.INTERN,
      EmploymentStatus.TRAINEE,
    ];
    if (!allowedReactivateStatuses.includes(status)) {
      throw new BadRequestException(
        'Reactivate status must be PERMANENT, PROBATION, CONTRACT, INTERN, or TRAINEE',
      );
    }
    const existing = await this.findOne(id);
    if (existing.isSystemAdmin) {
      throw new BadRequestException(
        'System administrator accounts cannot be reactivated as staff',
      );
    }
    if (ACTIVE_EMPLOYMENT_STATUSES.includes(existing.status)) {
      throw new BadRequestException('This staff member is already active');
    }

    await this.settings.assertRoleCapacity(existing.role, id);

    const reactivated = await this.prisma.user.update({
      where: { id },
      data: {
        status,
        resignedAt: null,
      },
      select: detailSelect,
    });
    invalidateActorGuardCache(this.prisma, id);

    await this.leave.syncEntitlements(
      id,
      reactivated.joinedAt,
      undefined,
      undefined,
      {
        gender: reactivated.gender,
        maritalStatus: reactivated.maritalStatus,
        status: reactivated.status,
        probationEndDate: reactivated.probationEndDate,
      },
    );

    return reactivated;
  }

  private assertNotSystemAdminStaff(email: string, role?: Role) {
    if (isSystemAdminEmail(email)) {
      throw new BadRequestException(
        `${email.trim().toLowerCase()} is a reserved administrator login and cannot be created as staff`,
      );
    }
    if (role && isSystemAdminRole(role)) {
      throw new BadRequestException(
        `${role} is an administrator role and cannot be assigned to staff. Use EMPLOYEE, HOD, COO, CEO, CFO, or CAO.`,
      );
    }
  }

  private toCreateData(
    dto: CreateUserDto,
    workSchedules?: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      isWorking: boolean;
    }>,
  ): Prisma.UserCreateInput {
    const names = resolveNameParts({
      fullName: dto.fullName,
      firstName: dto.firstName,
      lastName: dto.lastName,
    });
    const staffType = dto.staffType ?? StaffType.NON_ACADEMIC;
    const joinedAt = this.toDate(dto.joinedAt) ?? new Date();
    const year = new Date().getFullYear();

    return {
      email: dto.email.trim().toLowerCase(),
      personalEmail: dto.personalEmail?.trim().toLowerCase(),
      employeeId: dto.employeeId?.trim(),
      title: dto.title,
      firstName: names.firstName,
      lastName: names.lastName,
      fullName: names.fullName,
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
      isSystemAdmin: false,
      joinedAt,
      probationEndDate: this.toDate(dto.probationEndDate),
      epfName: dto.epfName?.trim() || null,
      resignedAt: this.toDate(dto.resignedAt),
      designation: dto.designation.trim(),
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
      shift: { connect: { id: dto.shiftId } },
      personalInfo: this.toPersonalInfoCreate(dto.personalInfo),
      spouse: this.toSpouseCreate(dto.spouse),
      children: this.toChildrenCreate(dto.children),
      secondaryRoles: this.toSecondaryRolesCreate(dto.secondaryRoles),
      workSchedules: workSchedules?.length
        ? { create: workSchedules }
        : undefined,
      leaveBalances: {
        create: buildLeaveBalanceCreates(joinedAt, year, new Date(), {
          gender: dto.gender,
          maritalStatus: dto.maritalStatus,
          status: dto.status ?? EmploymentStatus.PERMANENT,
          probationEndDate: dto.probationEndDate
            ? new Date(dto.probationEndDate)
            : null,
        }),
      },
      compOffBalances: { create: { year, earnedDays: 0, usedDays: 0 } },
    };
  }

  private toUpdateData(dto: UpdateUserDto): Prisma.UserUpdateInput {
    const data: Prisma.UserUpdateInput = {};

    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.personalEmail !== undefined) {
      data.personalEmail = dto.personalEmail.trim().toLowerCase();
    }
    if (dto.employeeId !== undefined) data.employeeId = dto.employeeId.trim();
    if (dto.title !== undefined) data.title = dto.title;

    if (dto.fullName !== undefined) {
      const names = resolveNameParts({
        fullName: dto.fullName,
        firstName: dto.firstName,
        lastName: dto.lastName,
      });
      data.fullName = names.fullName;
      data.firstName = names.firstName;
      data.lastName = names.lastName;
    } else {
      if (dto.firstName !== undefined) {
        data.firstName = dto.firstName.trim() || null;
      }
      if (dto.lastName !== undefined) {
        data.lastName = dto.lastName.trim() || null;
      }
    }

    if (dto.nic !== undefined) data.nic = dto.nic.trim();
    if (dto.dateOfBirth !== undefined)
      data.dateOfBirth = this.toDate(dto.dateOfBirth);
    if (dto.maritalStatus !== undefined) data.maritalStatus = dto.maritalStatus;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.address !== undefined) data.address = dto.address.trim();
    if (dto.emergencyContactName !== undefined) {
      data.emergencyContactName = dto.emergencyContactName.trim();
    }
    if (dto.emergencyContactRelationship !== undefined) {
      data.emergencyContactRelationship =
        dto.emergencyContactRelationship.trim();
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
    if (dto.resignedAt !== undefined)
      data.resignedAt = this.toDate(dto.resignedAt);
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
    if (dto.cvFileName !== undefined)
      data.cvFileName = dto.cvFileName.trim() || null;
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
      data.shift = { connect: { id: dto.shiftId } };
    }

    return data;
  }

  private async syncWorkSchedulesFromShiftId(userId: string, shiftId: string) {
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      select: { startTime: true, endTime: true, offDays: true },
    });
    if (!shift) {
      throw new BadRequestException('Shift not found');
    }
    const schedules = buildWorkSchedulesFromShift(shift);
    await this.prisma.$transaction([
      this.prisma.workSchedule.deleteMany({ where: { userId } }),
      this.prisma.workSchedule.createMany({
        data: schedules.map((schedule) => ({ userId, ...schedule })),
      }),
    ]);
  }

  private assertAdmin(actorRole?: Role) {
    this.assertStaffManager(actorRole);
  }

  private assertStaffManager(actorRole?: Role) {
    if (!actorRole || !STAFF_MANAGE_ROLES.has(actorRole)) {
      throw new ForbiddenException('Only HR and DI can manage staff records');
    }
  }

  private async assertProfileFiles(dto: {
    profileImageUrl?: string;
    bannerImageUrl?: string;
    cvUrl?: string;
    cvFileName?: string;
  }) {
    const limits = await this.settings.getUploadLimits();
    if (dto.profileImageUrl) {
      await assertUpload({
        kind: 'photo',
        dataUrl: dto.profileImageUrl,
        maxSizeMB: limits.maxPhotoSizeMB,
      });
    }
    if (dto.bannerImageUrl) {
      await assertUpload({
        kind: 'photo',
        dataUrl: dto.bannerImageUrl,
        maxSizeMB: limits.maxPhotoSizeMB,
      });
    }
    if (dto.cvUrl || dto.cvFileName) {
      await assertUpload({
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
    const normalized = normalizeStaffIdInput(employeeId);
    const existing = await this.prisma.user.findFirst({
      where: { employeeId: { equals: normalized, mode: 'insensitive' } },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        'A user with this employee ID already exists',
      );
    }
  }

  /** Reject import rows that would exceed configured role headcount limits. */
  private async validateImportRoleLimits(
    rows: ParsedStaffImportRow[],
  ): Promise<StaffImportRowError[]> {
    const limits = await this.settings.getRoleLimits();
    const limitByRole = new Map(limits.map((row) => [row.role, row] as const));
    const errors: StaffImportRowError[] = [];
    const acceptedByRole = new Map<Role, number>();

    for (const row of rows) {
      if (!isStaffLimitRole(row.role)) continue;
      if (!ACTIVE_EMPLOYMENT_STATUSES.includes(row.status)) continue;
      const limit = limitByRole.get(row.role);
      if (!limit || limit.unlimited || limit.maxCount === null) continue;

      const alreadyAccepted = acceptedByRole.get(row.role) ?? 0;
      if (limit.activeCount + alreadyAccepted >= limit.maxCount) {
        const label = roleLimitLabel(row.role);
        errors.push({
          row: row.row,
          field: 'role',
          message: `${label} role limit reached (max ${limit.maxCount} active). Soft-deleted staff do not count.`,
        });
        continue;
      }
      acceptedByRole.set(row.role, alreadyAccepted + 1);
    }

    return errors;
  }

  private async findActiveCooId() {
    const coo = await this.prisma.user.findFirst({
      where: {
        role: Role.COO,
        status: { in: ACTIVE_EMPLOYMENT_STATUSES },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return coo?.id ?? null;
  }

  /** Default supervisor: COO for HODs, department HOD for other staff. */
  private async resolveDefaultSupervisorId(
    role: Role,
    departmentId: string | null | undefined,
    excludeUserId?: string,
  ) {
    if (role === Role.HOD) {
      return this.findActiveCooId();
    }
    if (!reportsToDepartmentHod(role)) {
      return null;
    }
    return findActiveDepartmentHodId(this.prisma, departmentId, excludeUserId);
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

  /** Heal missing employee → department HOD links (e.g. after bulk import). */
  async syncDepartmentSupervisorLinks() {
    await syncAllDepartmentSupervisorLinks(this.prisma);
    return { ok: true as const };
  }

  /**
   * Next Staff ID for the sequence:
   * - numeric: MAX(pure-digit employeeId) + 1 → "56"
   * - temporary: MAX(T#) + 1 → "T1"
   * Gaps ignored; the other format is not considered.
   */
  private async nextEmployeeId(temporary = false) {
    if (temporary) {
      const rows = await this.prisma.$queryRaw<
        Array<{ max: bigint | number | null }>
      >`
        SELECT MAX(CAST(SUBSTRING("employeeId" FROM 2) AS INTEGER)) AS max
        FROM users
        WHERE "employeeId" IS NOT NULL
          AND "employeeId" ~ '^T[0-9]+$'
      `;
      const raw = rows[0]?.max;
      const max = raw == null ? 0 : Number(raw);
      return `T${(Number.isFinite(max) ? max : 0) + 1}`;
    }

    const rows = await this.prisma.$queryRaw<
      Array<{ max: bigint | number | null }>
    >`
      SELECT MAX(CAST("employeeId" AS INTEGER)) AS max
      FROM users
      WHERE "employeeId" IS NOT NULL
        AND "employeeId" ~ '^[0-9]+$'
    `;
    const raw = rows[0]?.max;
    const max = raw == null ? 0 : Number(raw);
    return String((Number.isFinite(max) ? max : 0) + 1);
  }

  private async assertDesignation(raw: string) {
    const name = raw.trim().replace(/\s+/g, ' ');
    const aliases: Record<string, string> = {
      'intern-front office': 'Front Office (Intern)',
      'junior front office executive': 'Front Office Junior Executive',
      'junior qa executive': 'QA Junior Executive',
      'junior student support executive': 'Student Support Junior Executive',
      'head of': 'Manager',
      'head of business management': 'Manager',
      'head of business studies': 'Manager',
      'head of mechanical engineering': 'Manager',
      'lecturer — mechanical engineering': 'Lecturer - Grade II',
      'lecturer - mechanical engineering': 'Lecturer - Grade II',
    };
    const canonical = aliases[name.toLowerCase()] ?? name;
    const found = await this.prisma.designation.findFirst({
      where: {
        isActive: true,
        name: { equals: canonical, mode: 'insensitive' },
      },
      select: { name: true },
    });
    if (!found) {
      throw new BadRequestException(
        `Unknown designation "${name}". Choose from the list or add a custom designation first.`,
      );
    }
    return found.name;
  }

  private async assertRelatedRecords(
    dto: {
      departmentId?: string | null;
      supervisorId?: string | null;
      shiftId?: string;
    },
    currentUserId?: string,
    staffType?: StaffType,
    options?: { allowInactiveShiftId?: string },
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
        select: { id: true, status: true },
      });
      if (!supervisor) {
        throw new BadRequestException('Supervisor not found');
      }
      if (INACTIVE_EMPLOYMENT_STATUSES.includes(supervisor.status)) {
        throw new BadRequestException(
          'An inactive staff member cannot be assigned as a supervisor',
        );
      }
    }

    if (dto.shiftId) {
      await this.shifts.assertAssignableShift(
        dto.shiftId,
        staffType ?? StaffType.NON_ACADEMIC,
        {
          requireActive: dto.shiftId !== options?.allowInactiveShiftId,
        },
      );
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
      title: dto.title ?? null,
      name: this.emptyToNull(dto.name),
      nic: this.emptyToNull(dto.nic),
      dateOfBirth: this.toDate(dto.dateOfBirth) ?? null,
      workplace: this.emptyToNull(dto.workplace),
      designation: this.emptyToNull(dto.designation),
      address: this.emptyToNull(dto.address),
      workplaceAddress: this.emptyToNull(dto.workplaceAddress),
      mobile: this.emptyToNull(dto.mobile),
      mobile2: this.emptyToNull(dto.mobile2),
      landline: this.emptyToNull(dto.landline),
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
        data.address,
        data.workplaceAddress,
        data.mobile,
        data.mobile2,
        data.landline,
        data.relationship,
      ]) &&
      !data.dateOfBirth &&
      !data.title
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
  ):
    | { create: Array<ReturnType<UserService['secondaryRoleData']>> }
    | undefined {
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
