import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  ACTIVE_EMPLOYMENT_STATUSES,
  DEFAULT_ROLE_LIMITS,
  isStaffLimitRole,
  roleLimitLabel,
  STAFF_LIMIT_ROLES,
} from '../common/role-limits';
import { assertUpload, parseDataUrl } from '../files/file-policy';
import {
  DEFAULT_CLASSROOM_LEAD_TIME_HOURS,
  DEFAULT_GENERATOR_LEAD_TIME_HOURS,
  DEFAULT_OTHER_FACILITY_LEAD_TIME_HOURS,
  GENERATOR_FACILITY_NAME,
} from '../bookings/facility-catalog';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateBookingLeadTimesDto } from './dto/update-booking-lead-times.dto';
import { UpdateRoleLimitsDto } from './dto/update-role-limits.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

const SETTINGS_ROLES = new Set<Role>([Role.HR, Role.DI]);

export type RoleLimitView = {
  role: Role;
  maxCount: number | null;
  unlimited: boolean;
  activeCount: number;
};

@Injectable()
export class SettingsService {
  private uploadLimitsCache: {
    expires: number;
    value: { maxPhotoSizeMB: number; maxDocumentSizeMB: number };
  } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lightweight, 30s-cached upload limits query that NEVER fetches multi-MB
   * `campusLogoUrl` or `leavePolicyPdfUrl` blobs on every file upload.
   */
  async getUploadLimits(): Promise<{
    maxPhotoSizeMB: number;
    maxDocumentSizeMB: number;
  }> {
    if (this.uploadLimitsCache && this.uploadLimitsCache.expires > Date.now()) {
      return this.uploadLimitsCache.value;
    }
    const row = await this.prisma.systemSettings.findUnique({
      where: { id: 'default' },
      select: { maxPhotoSizeMB: true, maxDocumentSizeMB: true },
    });
    const value = row ?? { maxPhotoSizeMB: 2, maxDocumentSizeMB: 5 };
    this.uploadLimitsCache = { expires: Date.now() + 30_000, value };
    return value;
  }

  async get() {
    return this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        maxPhotoSizeMB: 2,
        maxDocumentSizeMB: 5,
        generatorLeadTimeHours: DEFAULT_GENERATOR_LEAD_TIME_HOURS,
        otherFacilityLeadTimeHours: DEFAULT_OTHER_FACILITY_LEAD_TIME_HOURS,
        classroomLeadTimeHours: DEFAULT_CLASSROOM_LEAD_TIME_HOURS,
        otConfirmationMinutes: 20,
      },
    });
  }

  /** Ensure default rows exist, then return limits with active staff counts. */
  async getRoleLimits(): Promise<RoleLimitView[]> {
    await this.ensureRoleLimitDefaults();

    const [rows, counts] = await Promise.all([
      this.prisma.roleLimit.findMany({
        where: { role: { in: STAFF_LIMIT_ROLES } },
        select: { role: true, maxCount: true },
      }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: {
          isSystemAdmin: false,
          role: { in: STAFF_LIMIT_ROLES },
          status: { in: ACTIVE_EMPLOYMENT_STATUSES },
        },
        _count: { _all: true },
      }),
    ]);

    const maxByRole = new Map(rows.map((row) => [row.role, row.maxCount]));
    const countByRole = new Map(
      counts.map((row) => [row.role, row._count._all]),
    );

    return STAFF_LIMIT_ROLES.map((role) => {
      const maxCount = maxByRole.has(role)
        ? (maxByRole.get(role) ?? null)
        : (DEFAULT_ROLE_LIMITS.find((d) => d.role === role)?.maxCount ?? null);
      return {
        role,
        maxCount,
        unlimited: maxCount === null,
        activeCount: countByRole.get(role) ?? 0,
      };
    });
  }

  async updateRoleLimits(dto: UpdateRoleLimitsDto): Promise<RoleLimitView[]> {
    if (!SETTINGS_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException('Only HR and DI can change role limits');
    }

    await this.ensureRoleLimitDefaults();

    for (const item of dto.limits) {
      if (!isStaffLimitRole(item.role)) {
        throw new BadRequestException(
          `${item.role} is not a staff role limit (HR, DI, and Admin & Logistics are system admins)`,
        );
      }
      if (
        item.maxCount !== undefined &&
        item.maxCount !== null &&
        item.maxCount < 1
      ) {
        throw new BadRequestException(
          'Role limit must be at least 1, or Unlimited',
        );
      }
    }
    if (dto.limits.length > 0) {
      await this.prisma.$transaction(
        dto.limits.map((item) =>
          this.prisma.roleLimit.upsert({
            where: { role: item.role },
            update: {
              maxCount: item.maxCount === undefined ? undefined : item.maxCount,
            },
            create: {
              role: item.role,
              maxCount:
                item.maxCount === undefined
                  ? (DEFAULT_ROLE_LIMITS.find((d) => d.role === item.role)
                      ?.maxCount ?? null)
                  : item.maxCount,
            },
          }),
        ),
      );
    }

    return this.getRoleLimits();
  }

  /**
   * Enforce max active users for a staff role.
   * Soft-deleted (RESIGNED / TERMINATED / DISMISSED) and system admins do not count.
   */
  async assertRoleCapacity(role: Role, excludeUserId?: string) {
    if (!isStaffLimitRole(role)) return;

    await this.ensureRoleLimitDefaults();
    const limit = await this.prisma.roleLimit.findUnique({
      where: { role },
      select: { maxCount: true },
    });
    if (!limit || limit.maxCount === null) return;

    const activeCount = await this.prisma.user.count({
      where: {
        role,
        isSystemAdmin: false,
        status: { in: ACTIVE_EMPLOYMENT_STATUSES },
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
    });

    if (activeCount >= limit.maxCount) {
      const label = roleLimitLabel(role);
      throw new ConflictException(
        `${label} role limit reached (max ${limit.maxCount} active). Soft-deleted staff do not count.`,
      );
    }
  }

  /** How many more active seats remain for a role (`null` = unlimited). */
  async remainingCapacity(role: Role): Promise<number | null> {
    if (!isStaffLimitRole(role)) return null;
    await this.ensureRoleLimitDefaults();
    const limit = await this.prisma.roleLimit.findUnique({
      where: { role },
      select: { maxCount: true },
    });
    if (!limit || limit.maxCount === null) return null;
    const activeCount = await this.prisma.user.count({
      where: {
        role,
        isSystemAdmin: false,
        status: { in: ACTIVE_EMPLOYMENT_STATUSES },
      },
    });
    return Math.max(0, limit.maxCount - activeCount);
  }

  private async ensureRoleLimitDefaults() {
    await this.prisma.roleLimit.createMany({
      data: DEFAULT_ROLE_LIMITS.map((row) => ({
        role: row.role,
        maxCount: row.maxCount,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * DI sets the three lead times. Generator hours are copied onto the Generator
   * facility type; the other value is copied onto every remaining facility type.
   */
  async updateBookingLeadTimes(dto: UpdateBookingLeadTimesDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can change booking lead times');
    }

    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.systemSettings.upsert({
        where: { id: 'default' },
        update: {
          generatorLeadTimeHours: dto.generatorLeadTimeHours,
          otherFacilityLeadTimeHours: dto.otherFacilityLeadTimeHours,
          classroomLeadTimeHours: dto.classroomLeadTimeHours,
        },
        create: {
          id: 'default',
          maxPhotoSizeMB: 2,
          maxDocumentSizeMB: 5,
          generatorLeadTimeHours: dto.generatorLeadTimeHours,
          otherFacilityLeadTimeHours: dto.otherFacilityLeadTimeHours,
          classroomLeadTimeHours: dto.classroomLeadTimeHours,
        },
        select: {
          generatorLeadTimeHours: true,
          otherFacilityLeadTimeHours: true,
          classroomLeadTimeHours: true,
        },
      });

      await tx.facilityType.updateMany({
        where: { name: GENERATOR_FACILITY_NAME },
        data: { leadTimeHours: dto.generatorLeadTimeHours },
      });
      await tx.facilityType.updateMany({
        where: { name: { not: GENERATOR_FACILITY_NAME } },
        data: { leadTimeHours: dto.otherFacilityLeadTimeHours },
      });

      return settings;
    });
  }

  async update(dto: UpdateSettingsDto) {
    if (!SETTINGS_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException('Only HR and DI can change system settings');
    }

    const current = await this.getUploadLimits();
    this.uploadLimitsCache = null;

    if (
      dto.maxPhotoSizeMB !== undefined ||
      dto.maxDocumentSizeMB !== undefined
    ) {
      if (dto.actorRole !== Role.DI) {
        throw new ForbiddenException('Only DI can change upload size limits');
      }
    }

    if (dto.campusLogoUrl !== undefined) {
      if (dto.actorRole !== Role.DI) {
        throw new ForbiddenException(
          'Only DI can upload or change the campus logo',
        );
      }
      if (dto.campusLogoUrl) {
        await assertUpload({
          kind: 'photo',
          dataUrl: dto.campusLogoUrl,
          maxSizeMB: current.maxPhotoSizeMB,
        });
      }
    }

    if (
      dto.leavePolicyPdfUrl !== undefined ||
      dto.leavePolicyFileName !== undefined
    ) {
      if (dto.actorRole !== Role.DI && dto.actorRole !== Role.HR) {
        throw new ForbiddenException(
          'Only DI and HR can manage the leave policy PDF',
        );
      }
    }

    if (dto.leavePolicyPdfUrl !== undefined && dto.leavePolicyPdfUrl) {
      await assertLeavePolicyPdf({
        dataUrl: dto.leavePolicyPdfUrl,
        fileName: dto.leavePolicyFileName,
        maxSizeMB: current.maxDocumentSizeMB,
      });
    }

    if (dto.otConfirmationMinutes !== undefined) {
      if (dto.actorRole !== Role.HR) {
        throw new ForbiddenException(
          'Only HR can change the OT confirmation interval',
        );
      }
    }

    const clearingPolicy =
      dto.leavePolicyPdfUrl !== undefined &&
      (!dto.leavePolicyPdfUrl || !dto.leavePolicyPdfUrl.trim());

    return this.prisma.systemSettings.update({
      where: { id: 'default' },
      data: {
        ...(dto.maxPhotoSizeMB !== undefined
          ? { maxPhotoSizeMB: dto.maxPhotoSizeMB }
          : {}),
        ...(dto.maxDocumentSizeMB !== undefined
          ? { maxDocumentSizeMB: dto.maxDocumentSizeMB }
          : {}),
        ...(dto.otConfirmationMinutes !== undefined
          ? { otConfirmationMinutes: dto.otConfirmationMinutes }
          : {}),
        ...(dto.leavePolicyPdfUrl !== undefined
          ? {
              leavePolicyPdfUrl: clearingPolicy
                ? null
                : dto.leavePolicyPdfUrl!.trim(),
              leavePolicyFileName: clearingPolicy
                ? null
                : dto.leavePolicyFileName?.trim() || 'leave-policy.pdf',
            }
          : {}),
        ...(dto.leavePolicyFileName !== undefined &&
        dto.leavePolicyPdfUrl === undefined
          ? {
              leavePolicyFileName: dto.leavePolicyFileName?.trim() || null,
            }
          : {}),
        ...(dto.campusLogoUrl !== undefined
          ? {
              campusLogoUrl: dto.campusLogoUrl?.trim()
                ? dto.campusLogoUrl.trim()
                : null,
            }
          : {}),
      },
    });
  }
}

async function assertLeavePolicyPdf(options: {
  dataUrl: string;
  fileName?: string | null;
  maxSizeMB: number;
}) {
  const name = options.fileName?.trim() ?? '';
  if (name && !name.toLowerCase().endsWith('.pdf')) {
    throw new BadRequestException('Leave policy must be a PDF file');
  }

  await assertUpload({
    kind: 'document',
    fileName: name || 'leave-policy.pdf',
    dataUrl: options.dataUrl,
    maxSizeMB: options.maxSizeMB,
  });

  const parsed = parseDataUrl(options.dataUrl);
  if (parsed?.mime && parsed.mime !== 'application/pdf') {
    throw new BadRequestException('Leave policy must be a PDF file');
  }
}
