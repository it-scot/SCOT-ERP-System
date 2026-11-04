import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  Prisma,
  ProcurementStatus,
  Role,
  TicketStatus,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddQuotationDto } from './dto/add-quotation.dto';
import { AddQuotationsBatchDto } from './dto/add-quotations-batch.dto';
import { CreateProcurementCommentDto } from './dto/create-procurement-comment.dto';
import { CreateProcurementDto } from './dto/create-procurement.dto';
import { DeleteQuotationDto } from './dto/delete-quotation.dto';
import { FindProcurementQueryDto } from './dto/find-procurement-query.dto';
import { SelectQuotationDto } from './dto/select-quotation.dto';
import { UpdateProcurementStatusDto } from './dto/update-procurement-status.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';

const EDITABLE: ProcurementStatus[] = [
  ProcurementStatus.PENDING,
  ProcurementStatus.QUOTATIONS_ADDED,
  ProcurementStatus.REJECTED,
];

const ACTIVE_TICKET: TicketStatus[] = [
  TicketStatus.OPEN,
  TicketStatus.IN_PROGRESS,
  TicketStatus.REOPENED,
];

const STATUS_LABEL: Record<ProcurementStatus, string> = {
  PENDING: 'Pending',
  QUOTATIONS_ADDED: 'Quotations added',
  SENT_TO_DI: 'Sent to DI',
  VERIFIED_BY_DI: 'Verified',
  PURCHASED: 'Purchased',
  HANDED_OVER: 'Handed over',
  REJECTED: 'Rejected',
};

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
  fileName: true,
  isSelected: true,
  notes: true,
  createdAt: true,
} satisfies Prisma.QuotationSelect;

const commentSelect = {
  id: true,
  procurementRequestId: true,
  authorId: true,
  message: true,
  createdAt: true,
  author: { select: staffSelect },
} satisfies Prisma.ProcurementCommentSelect;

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
  sentToDiAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  requestedBy: { select: staffSelect },
  verifiedBy: { select: staffSelect },
  linkedTicket: { select: ticketSelect },
  quotations: {
    orderBy: { createdAt: 'asc' },
    select: quotationSelect,
  },
  comments: {
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: commentSelect,
  },
} satisfies Prisma.ProcurementRequestSelect;

const ALLOWED: Record<ProcurementStatus, ProcurementStatus[]> = {
  PENDING: [ProcurementStatus.QUOTATIONS_ADDED, ProcurementStatus.REJECTED],
  QUOTATIONS_ADDED: [ProcurementStatus.SENT_TO_DI, ProcurementStatus.REJECTED],
  SENT_TO_DI: [ProcurementStatus.VERIFIED_BY_DI, ProcurementStatus.REJECTED],
  VERIFIED_BY_DI: [ProcurementStatus.PURCHASED],
  PURCHASED: [ProcurementStatus.HANDED_OVER],
  HANDED_OVER: [],
  REJECTED: [ProcurementStatus.QUOTATIONS_ADDED, ProcurementStatus.SENT_TO_DI],
};

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateProcurementDto) {
    this.assertDi(dto.actorRole);
    const actor = await this.requireUser(dto.actorUserId);
    await this.requireUser(dto.requestedById);
    await this.assertTicket(dto.linkedTicketId, true);

    const request = await this.prisma.procurementRequest.create({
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

    await this.notifyAdmins({
      type: NotificationType.PROCUREMENT_CREATED,
      title: 'New procurement request',
      message: `${actor.fullName} created “${request.title}” (${STATUS_LABEL.PENDING}).`,
      procurementRequestId: request.id,
      excludeUserId: actor.id,
    });

    return request;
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

  async listComments(requestId: string) {
    await this.requireRequest(requestId);
    return this.prisma.procurementComment.findMany({
      where: { procurementRequestId: requestId },
      select: commentSelect,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async addComment(requestId: string, dto: CreateProcurementCommentDto) {
    this.assertProcurementActor(dto.actorRole);
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    const message = dto.message.trim();
    if (!message) {
      throw new BadRequestException('Comment cannot be empty');
    }

    const comment = await this.prisma.procurementComment.create({
      data: {
        procurementRequestId: requestId,
        authorId: actor.id,
        message,
      },
      select: commentSelect,
    });

    const preview =
      message.length > 120 ? `${message.slice(0, 117).trimEnd()}…` : message;

    if (dto.actorRole === Role.DI) {
      await this.notifyAdmins({
        type: NotificationType.PROCUREMENT_COMMENT,
        title: 'Procurement comment',
        message: `${actor.fullName} on “${request.title}”: ${preview}`,
        procurementRequestId: requestId,
        excludeUserId: actor.id,
      });
    } else {
      if (request.requestedById !== actor.id) {
        await this.notifications.create({
          userId: request.requestedById,
          type: NotificationType.PROCUREMENT_COMMENT,
          title: 'Procurement comment',
          message: `${actor.fullName} on “${request.title}”: ${preview}`,
          procurementRequestId: requestId,
        });
      }
    }

    return comment;
  }

  async addQuotation(requestId: string, dto: AddQuotationDto) {
    this.assertAdmin(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.create({
        data: {
          procurementRequestId: requestId,
          supplierName: dto.supplierName.trim(),
          amount: dto.amount,
          fileUrl: dto.fileUrl?.trim() || null,
          fileName: dto.fileName?.trim() || null,
          notes: dto.notes?.trim() || null,
        },
      });

      await this.markQuotationsAdded(tx, requestId, request.status);

      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async addQuotationsBatch(requestId: string, dto: AddQuotationsBatchDto) {
    this.assertAdmin(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.createMany({
        data: dto.quotations.map((quote) => ({
          procurementRequestId: requestId,
          supplierName: quote.supplierName.trim(),
          amount: quote.amount,
          fileUrl: quote.fileUrl?.trim() || null,
          fileName: quote.fileName?.trim() || null,
          notes: quote.notes?.trim() || null,
        })),
      });

      await this.markQuotationsAdded(tx, requestId, request.status);

      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async updateQuotation(
    requestId: string,
    quotationId: string,
    dto: UpdateQuotationDto,
  ) {
    this.assertAdmin(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);
    await this.requireQuotation(requestId, quotationId);

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotationId },
        data: {
          ...(dto.supplierName !== undefined
            ? { supplierName: dto.supplierName.trim() }
            : {}),
          ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
          ...(dto.fileUrl !== undefined
            ? { fileUrl: dto.fileUrl?.trim() || null }
            : {}),
          ...(dto.fileName !== undefined
            ? { fileName: dto.fileName?.trim() || null }
            : {}),
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
        },
      });

      await this.markQuotationsAdded(tx, requestId, request.status);

      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async deleteQuotation(
    requestId: string,
    quotationId: string,
    dto: DeleteQuotationDto,
  ) {
    this.assertAdmin(dto.actorRole);
    await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);
    await this.requireQuotation(requestId, quotationId);

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.delete({ where: { id: quotationId } });

      const remaining = await tx.quotation.count({
        where: { procurementRequestId: requestId },
      });

      if (remaining === 0 && request.status !== ProcurementStatus.PENDING) {
        await tx.procurementRequest.update({
          where: { id: requestId },
          data: {
            status: ProcurementStatus.PENDING,
            rejectionReason: null,
            sentToDiAt: null,
            verifiedById: null,
            verifiedAt: null,
          },
        });
      } else if (request.status === ProcurementStatus.REJECTED) {
        await this.markQuotationsAdded(tx, requestId, request.status);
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
    const request = await this.requireRequest(requestId);

    const adminEditable =
      dto.actorRole === Role.ADMIN_LOGISTICS && EDITABLE.includes(request.status);
    const diSelecting =
      dto.actorRole === Role.DI && request.status === ProcurementStatus.SENT_TO_DI;

    if (!adminEditable && !diSelecting) {
      throw new BadRequestException(
        'Quotations can only be selected while Admin is preparing them or after they are sent to DI',
      );
    }

    await this.requireQuotation(requestId, quotationId);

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
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(id);

    const allowed = ALLOWED[request.status];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot move a ${request.status} request to ${dto.status}`,
      );
    }

    if (dto.status === ProcurementStatus.SENT_TO_DI) {
      const quoteCount = await this.prisma.quotation.count({
        where: { procurementRequestId: id },
      });
      if (quoteCount < 1) {
        throw new BadRequestException(
          'Add at least one quotation before sending to DI',
        );
      }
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

    if (dto.status === ProcurementStatus.REJECTED) {
      if (request.status !== ProcurementStatus.SENT_TO_DI) {
        throw new BadRequestException(
          'Only DI can reject a request after it has been sent for verification',
        );
      }
      if (dto.actorRole !== Role.DI) {
        throw new ForbiddenException('Only DI can reject a selected quotation');
      }
      if (!dto.rejectionReason?.trim()) {
        throw new BadRequestException('A rejection reason is required');
      }
    }

    const updated = await this.prisma.procurementRequest.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === ProcurementStatus.SENT_TO_DI
          ? {
              sentToDiAt: new Date(),
              rejectionReason: null,
              verifiedById: null,
              verifiedAt: null,
            }
          : {}),
        ...(dto.status === ProcurementStatus.VERIFIED_BY_DI
          ? {
              verifiedById: dto.actorUserId,
              verifiedAt: new Date(),
              rejectionReason: null,
            }
          : {}),
        ...(dto.status === ProcurementStatus.REJECTED
          ? {
              rejectionReason: dto.rejectionReason!.trim(),
              verifiedById: null,
              verifiedAt: null,
              sentToDiAt: null,
            }
          : {}),
        ...(dto.status === ProcurementStatus.QUOTATIONS_ADDED
          ? { rejectionReason: null }
          : {}),
      },
      select: requestSelect,
    });

    await this.notifyStatusChange({
      request: updated,
      status: dto.status,
      actorName: actor.fullName,
      actorId: actor.id,
      rejectionReason: dto.rejectionReason?.trim(),
    });

    return updated;
  }

  private async notifyStatusChange(input: {
    request: { id: string; title: string; requestedById: string };
    status: ProcurementStatus;
    actorName: string;
    actorId: string;
    rejectionReason?: string;
  }) {
    const label = STATUS_LABEL[input.status];
    const base = `${input.actorName} updated “${input.request.title}” → ${label}`;

    if (input.status === ProcurementStatus.SENT_TO_DI) {
      await this.notifications.create({
        userId: input.request.requestedById,
        type: NotificationType.PROCUREMENT_SENT_TO_DI,
        title: 'Quotations ready for review',
        message: `${base}.`,
        procurementRequestId: input.request.id,
      });
      return;
    }

    if (input.status === ProcurementStatus.VERIFIED_BY_DI) {
      await this.notifyAdmins({
        type: NotificationType.PROCUREMENT_VERIFIED,
        title: 'Quotation verified',
        message: `${base}.`,
        procurementRequestId: input.request.id,
        excludeUserId: input.actorId,
      });
      return;
    }

    if (input.status === ProcurementStatus.REJECTED) {
      const reason = input.rejectionReason
        ? ` Reason: ${input.rejectionReason}`
        : '';
      await this.notifyAdmins({
        type: NotificationType.PROCUREMENT_REJECTED,
        title: 'Quotation rejected',
        message: `${base}.${reason}`,
        procurementRequestId: input.request.id,
        excludeUserId: input.actorId,
      });
      return;
    }

    if (input.status === ProcurementStatus.PURCHASED) {
      await this.notifications.create({
        userId: input.request.requestedById,
        type: NotificationType.PROCUREMENT_PURCHASED,
        title: 'Marked as purchased',
        message: `${base}.`,
        procurementRequestId: input.request.id,
      });
      return;
    }

    if (input.status === ProcurementStatus.HANDED_OVER) {
      await this.notifications.create({
        userId: input.request.requestedById,
        type: NotificationType.PROCUREMENT_HANDED_OVER,
        title: 'Marked as handed over',
        message: `${base}.`,
        procurementRequestId: input.request.id,
      });
    }
  }

  private async notifyAdmins(input: {
    type: NotificationType;
    title: string;
    message: string;
    procurementRequestId: string;
    excludeUserId?: string;
  }) {
    const admins = await this.prisma.user.findMany({
      where: {
        role: Role.ADMIN_LOGISTICS,
        status: { notIn: ['RESIGNED', 'TERMINATED'] },
      },
      select: { id: true },
    });

    for (const admin of admins) {
      if (input.excludeUserId && admin.id === input.excludeUserId) continue;
      await this.notifications.create({
        userId: admin.id,
        type: input.type,
        title: input.title,
        message: input.message,
        procurementRequestId: input.procurementRequestId,
      });
    }
  }

  private async markQuotationsAdded(
    tx: Prisma.TransactionClient,
    requestId: string,
    currentStatus: ProcurementStatus,
  ) {
    if (
      currentStatus === ProcurementStatus.PENDING ||
      currentStatus === ProcurementStatus.REJECTED
    ) {
      await tx.procurementRequest.update({
        where: { id: requestId },
        data: {
          status: ProcurementStatus.QUOTATIONS_ADDED,
          rejectionReason: null,
          sentToDiAt: null,
          verifiedById: null,
          verifiedAt: null,
        },
      });
    }
  }

  private assertEditable(status: ProcurementStatus) {
    if (!EDITABLE.includes(status)) {
      throw new BadRequestException(
        'Quotations are locked after they are sent to DI',
      );
    }
  }

  private assertDi(role: Role) {
    if (role !== Role.DI) {
      throw new ForbiddenException(
        'Only DI can create or verify procurement requests',
      );
    }
  }

  private assertAdmin(role: Role) {
    if (role !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only Admin & Logistics can manage quotations and complete purchases',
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
    if (status === ProcurementStatus.REJECTED) {
      this.assertDi(role);
      return;
    }
    if (
      status === ProcurementStatus.PURCHASED ||
      status === ProcurementStatus.HANDED_OVER ||
      status === ProcurementStatus.QUOTATIONS_ADDED ||
      status === ProcurementStatus.SENT_TO_DI
    ) {
      this.assertAdmin(role);
      return;
    }
    this.assertProcurementActor(role);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, role: true },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireRequest(id: string) {
    const request = await this.prisma.procurementRequest.findUnique({
      where: { id },
      select: { id: true, status: true, title: true, requestedById: true },
    });
    if (!request) {
      throw new NotFoundException('Procurement request not found');
    }
    return request;
  }

  private async requireQuotation(requestId: string, quotationId: string) {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      select: { id: true, procurementRequestId: true },
    });
    if (!quotation || quotation.procurementRequestId !== requestId) {
      throw new NotFoundException('Quotation not found on this request');
    }
    return quotation;
  }

  private async assertTicket(ticketId?: string, requireActive = false) {
    if (!ticketId) return;
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, status: true },
    });
    if (!ticket) {
      throw new BadRequestException('Linked ticket was not found');
    }
    if (requireActive && !ACTIVE_TICKET.includes(ticket.status)) {
      throw new BadRequestException(
        'Linked ticket must be Open, In Progress, or Reopened',
      );
    }
  }
}
