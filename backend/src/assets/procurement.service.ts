import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProcurementStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddQuotationDto } from './dto/add-quotation.dto';
import { CreateProcurementDto } from './dto/create-procurement.dto';
import { FindProcurementQueryDto } from './dto/find-procurement-query.dto';
import { SelectQuotationDto } from './dto/select-quotation.dto';
import { UpdateProcurementStatusDto } from './dto/update-procurement-status.dto';

const staffSelect = {
  id: true,
  fullName: true,
  employeeId: true,
  email: true,
  role: true,
} satisfies Prisma.UserSelect;

const ticketSelect = {
  id: true,
  ticketNo: true,
  title: true,
  status: true,
} satisfies Prisma.TicketSelect;

const quotationSelect = {
  id: true,
  procurementRequestId: true,
  supplierName: true,
  amount: true,
  fileUrl: true,
  isSelected: true,
  notes: true,
  createdAt: true,
} satisfies Prisma.QuotationSelect;

const requestSelect = {
  id: true,
  requestedById: true,
  linkedTicketId: true,
  title: true,
  description: true,
  specifications: true,
  quantity: true,
  status: true,
  verifiedById: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
  requestedBy: { select: staffSelect },
  verifiedBy: { select: staffSelect },
  linkedTicket: { select: ticketSelect },
  quotations: {
    orderBy: { createdAt: 'asc' },
    select: quotationSelect,
  },
} satisfies Prisma.ProcurementRequestSelect;

const ALLOWED: Record<ProcurementStatus, ProcurementStatus[]> = {
  PENDING: [ProcurementStatus.QUOTATIONS_ADDED, ProcurementStatus.REJECTED],
  QUOTATIONS_ADDED: [
    ProcurementStatus.VERIFIED_BY_DI,
    ProcurementStatus.REJECTED,
  ],
  VERIFIED_BY_DI: [ProcurementStatus.PURCHASED, ProcurementStatus.REJECTED],
  PURCHASED: [ProcurementStatus.HANDED_OVER],
  HANDED_OVER: [],
  REJECTED: [],
};

@Injectable()
export class ProcurementService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateProcurementDto) {
    this.assertDi(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    await this.requireUser(dto.requestedById);
    await this.assertTicket(dto.linkedTicketId);

    return this.prisma.procurementRequest.create({
      data: {
        requestedById: dto.requestedById,
        linkedTicketId: dto.linkedTicketId || null,
        title: dto.title.trim(),
        description: dto.description.trim(),
        specifications: dto.specifications.trim(),
        quantity: dto.quantity,
      },
      select: requestSelect,
    });
  }

  async findAll(query: FindProcurementQueryDto) {
    return this.prisma.procurementRequest.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.requestedById ? { requestedById: query.requestedById } : {}),
        ...(query.linkedTicketId ? { linkedTicketId: query.linkedTicketId } : {}),
      },
      select: requestSelect,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async findOne(id: string) {
    const request = await this.prisma.procurementRequest.findUnique({
      where: { id },
      select: requestSelect,
    });
    if (!request) {
      throw new NotFoundException('Procurement request not found');
    }
    return request;
  }

  async addQuotation(requestId: string, dto: AddQuotationDto) {
    this.assertAdmin(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    if (
      request.status === ProcurementStatus.REJECTED ||
      request.status === ProcurementStatus.HANDED_OVER
    ) {
      throw new BadRequestException(
        'Quotations cannot be added to a closed request',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.create({
        data: {
          procurementRequestId: requestId,
          supplierName: dto.supplierName.trim(),
          amount: dto.amount,
          fileUrl: dto.fileUrl?.trim() || null,
          notes: dto.notes?.trim() || null,
        },
      });

      if (request.status === ProcurementStatus.PENDING) {
        await tx.procurementRequest.update({
          where: { id: requestId },
          data: { status: ProcurementStatus.QUOTATIONS_ADDED },
        });
      }

      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async selectQuotation(
    requestId: string,
    quotationId: string,
    dto: SelectQuotationDto,
  ) {
    this.assertProcurementActor(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    await this.requireRequest(requestId);

    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      select: { id: true, procurementRequestId: true },
    });
    if (!quotation || quotation.procurementRequestId !== requestId) {
      throw new NotFoundException('Quotation not found on this request');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.updateMany({
        where: { procurementRequestId: requestId },
        data: { isSelected: false },
      });
      await tx.quotation.update({
        where: { id: quotationId },
        data: { isSelected: true },
      });
      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async updateStatus(id: string, dto: UpdateProcurementStatusDto) {
    this.assertStatusActor(dto.actorRole, dto.status);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(id);

    const allowed = ALLOWED[request.status];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot move a ${request.status} request to ${dto.status}`,
      );
    }

    if (dto.status === ProcurementStatus.VERIFIED_BY_DI) {
      const selected = await this.prisma.quotation.findFirst({
        where: { procurementRequestId: id, isSelected: true },
        select: { id: true },
      });
      if (!selected) {
        throw new BadRequestException(
          'Select a quotation before verifying the request',
        );
      }
    }

    return this.prisma.procurementRequest.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === ProcurementStatus.VERIFIED_BY_DI
          ? { verifiedById: dto.actorUserId, verifiedAt: new Date() }
          : {}),
      },
      select: requestSelect,
    });
  }

  private assertDi(role: Role) {
    if (role !== Role.DI) {
      throw new ForbiddenException('Only DI can create or verify procurement requests');
    }
  }

  private assertAdmin(role: Role) {
    if (role !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only Admin & Logistics can add quotations and complete purchases',
      );
    }
  }

  private assertProcurementActor(role: Role) {
    if (role !== Role.DI && role !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only DI or Admin & Logistics can update procurement',
      );
    }
  }

  private assertStatusActor(role: Role, status: ProcurementStatus) {
    if (status === ProcurementStatus.VERIFIED_BY_DI) {
      this.assertDi(role);
      return;
    }
    if (
      status === ProcurementStatus.PURCHASED ||
      status === ProcurementStatus.HANDED_OVER ||
      status === ProcurementStatus.QUOTATIONS_ADDED
    ) {
      this.assertAdmin(role);
      return;
    }
    if (status === ProcurementStatus.REJECTED) {
      this.assertProcurementActor(role);
      return;
    }
    this.assertProcurementActor(role);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireRequest(id: string) {
    const request = await this.prisma.procurementRequest.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!request) {
      throw new NotFoundException('Procurement request not found');
    }
    return request;
  }

  private async assertTicket(ticketId?: string) {
    if (!ticketId) return;
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true },
    });
    if (!ticket) {
      throw new BadRequestException('Linked ticket was not found');
    }
  }
}
