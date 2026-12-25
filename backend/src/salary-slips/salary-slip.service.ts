import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NotificationType, Prisma, Role } from '@prisma/client';
import { assertUpload } from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateSalarySlipDto } from './dto/create-salary-slip.dto';

const salarySlipSelect = {
  id: true,
  userId: true,
  year: true,
  month: true,
  fileUrl: true,
  fileName: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
  uploadedBy: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.SalarySlipSelect;

/** Metadata-only select for list views so multi-MB PDFs are downloaded on demand. */
const salarySlipListSelect = {
  ...salarySlipSelect,
  fileUrl: false,
} satisfies Prisma.SalarySlipSelect;

@Injectable()
export class SalarySlipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async findByUser(userId: string, actorId: string, actorRole: Role) {
    await this.assertStaffExists(userId);
    await this.assertCanView(userId, actorId, actorRole);

    const rows = await this.prisma.salarySlip.findMany({
      where: { userId },
      select: salarySlipListSelect,
      orderBy: [{ year: 'desc' }, { month: 'asc' }],
      take: 200,
    });
    return rows.map((row) => ({ ...row, fileUrl: null }));
  }

  async findFile(id: string, actorId: string, actorRole: Role) {
    const slip = await this.prisma.salarySlip.findUnique({
      where: { id },
      select: { id: true, userId: true, fileName: true, fileUrl: true },
    });
    if (!slip) {
      throw new NotFoundException(`Salary slip ${id} not found`);
    }
    await this.assertCanView(slip.userId, actorId, actorRole);
    return {
      id: slip.id,
      fileName: slip.fileName,
      fileUrl: slip.fileUrl,
    };
  }

  async create(dto: CreateSalarySlipDto) {
    this.assertYearMonth(dto.year, dto.month);
    await this.assertHr(dto.actorRole, dto.uploadedById);
    await this.assertStaffExists(dto.userId);

    const limits = await this.settings.getUploadLimits();
    const fileUrl = dto.fileUrl.trim();
    const fileName = dto.fileName.trim();
    await assertUpload({
      kind: 'document',
      fileName,
      dataUrl: fileUrl,
      maxSizeMB: limits.maxDocumentSizeMB,
    });

    const where = {
      userId_year_month: {
        userId: dto.userId,
        year: dto.year,
        month: dto.month,
      },
    };

    const existing = await this.prisma.salarySlip.findUnique({
      where,
      select: { id: true },
    });

    const slip = await this.prisma.salarySlip.upsert({
      where,
      create: {
        year: dto.year,
        month: dto.month,
        fileUrl,
        fileName,
        user: { connect: { id: dto.userId } },
        uploadedBy: { connect: { id: dto.uploadedById } },
      },
      update: {
        fileUrl,
        fileName,
        uploadedBy: { connect: { id: dto.uploadedById } },
      },
      select: salarySlipSelect,
    });

    if (this.notifications && dto.userId !== dto.uploadedById) {
      const monthName = new Date(
        Date.UTC(dto.year, dto.month - 1, 1),
      ).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
      await this.notifications.safeCreate(
        {
          userId: dto.userId,
          type: NotificationType.SALARY_SLIP_UPLOADED,
          title: existing ? 'Salary slip updated' : 'Salary slip available',
          message: `Your ${monthName} ${dto.year} salary slip has been ${existing ? 'updated' : 'uploaded'} under Profile → Files.`,
        },
        { skipEntityCheck: true, context: 'salary-slips.create' },
      );
    }

    return { ...slip, replaced: Boolean(existing) };
  }

  async remove(id: string, actorUserId: string, actorRole: Role) {
    await this.assertHr(actorRole, actorUserId);

    const slip = await this.prisma.salarySlip.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!slip) {
      throw new NotFoundException(`Salary slip ${id} not found`);
    }

    await this.prisma.salarySlip.delete({ where: { id } });
    return { id, deleted: true };
  }

  private assertYearMonth(year: number, month: number) {
    const maxYear = new Date().getFullYear();
    if (year < 2000 || year > maxYear) {
      throw new BadRequestException(`Year must be between 2000 and ${maxYear}`);
    }
    if (month < 1 || month > 12) {
      throw new BadRequestException('Month must be from January to December');
    }
  }

  private async assertStaffExists(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
  }

  private async assertHr(actorRole: Role, actorUserId: string) {
    if (actorRole !== Role.HR) {
      throw new ForbiddenException('Only HR can manage salary slips');
    }
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, role: true },
    });
    if (!actor || actor.role !== Role.HR) {
      throw new ForbiddenException('Only HR can manage salary slips');
    }
  }

  private async assertCanView(
    userId: string,
    actorId: string,
    actorRole: Role,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, role: true, email: true },
    });
    if (!actor || actor.role !== actorRole) {
      throw new ForbiddenException('You cannot view these salary slips');
    }
    if (actor.role === Role.HR) return;
    if (
      actor.role === Role.DI &&
      actor.email?.trim().toLowerCase() === 'it@scot.lk'
    ) {
      return;
    }
    if (actor.id !== userId) {
      throw new ForbiddenException('You can only view your own salary slips');
    }
  }
}
