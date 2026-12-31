import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetCategory,
  NotificationType,
  Prisma,
  ProcurementStatus,
  Role,
  TicketStatus,
} from '@prisma/client';
import { formatPersonName } from '../common/person-name';
import { assertUpload, parseDataUrl } from '../files/file-policy';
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
  PENDING_COO: 'Pending COO',
  APPROVED_BY_COO: 'COO approved',
  PURCHASED: 'Purchased',
  HANDED_OVER: 'Handed over',
  REJECTED: 'Rejected',
};

const staffSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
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

const quotationListSelect = {
  id: true,
  procurementRequestId: true,
  supplierName: true,
  amount: true,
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

const activitySelect = {
  id: true,
  procurementRequestId: true,
  actorId: true,
  action: true,
  message: true,
  metadata: true,
  createdAt: true,
  actor: { select: staffSelect },
} satisfies Prisma.ProcurementActivitySelect;

const requestSelect = {
  id: true,
  requestedById: true,
  linkedTicketId: true,
  category: true,
  title: true,
  description: true,
  specifications: true,
  quantity: true,
  status: true,
  verifiedById: true,
  verifiedAt: true,
  sentToDiAt: true,
  cooApprovedById: true,
  cooApprovedAt: true,
  purchasedAt: true,
  handedOverAt: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  requestedBy: { select: staffSelect },
  verifiedBy: { select: staffSelect },
  cooApprovedBy: { select: staffSelect },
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
  activities: {
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: activitySelect,
  },
} satisfies Prisma.ProcurementRequestSelect;

const requestListSelect = {
  ...requestSelect,
  quotations: {
    orderBy: { createdAt: 'asc' as const },
    select: quotationListSelect,
  },
  comments: {
    orderBy: { createdAt: 'desc' as const },
    take: 20,
    select: commentSelect,
  },
  activities: {
    orderBy: { createdAt: 'desc' as const },
    take: 20,
    select: activitySelect,
  },
} satisfies Prisma.ProcurementRequestSelect;

const ALLOWED_IT: Record<ProcurementStatus, ProcurementStatus[]> = {
  PENDING: [ProcurementStatus.QUOTATIONS_ADDED, ProcurementStatus.REJECTED],
  QUOTATIONS_ADDED: [ProcurementStatus.SENT_TO_DI, ProcurementStatus.REJECTED],
  SENT_TO_DI: [ProcurementStatus.PENDING_COO, ProcurementStatus.REJECTED],
  // Legacy rows that were verified before COO step existed
  VERIFIED_BY_DI: [
    ProcurementStatus.PENDING_COO,
    ProcurementStatus.APPROVED_BY_COO,
  ],
  PENDING_COO: [
    ProcurementStatus.APPROVED_BY_COO,
    ProcurementStatus.QUOTATIONS_ADDED,
  ],
  APPROVED_BY_COO: [ProcurementStatus.PURCHASED],
  PURCHASED: [ProcurementStatus.HANDED_OVER],
  HANDED_OVER: [],
  REJECTED: [ProcurementStatus.QUOTATIONS_ADDED, ProcurementStatus.SENT_TO_DI],
};

/** Admin-led Non-IT: Draft → Quotes → Sent to COO → Approved → Purchased (no DI / handover). */
const ALLOWED_NON_IT: Record<ProcurementStatus, ProcurementStatus[]> = {
  PENDING: [ProcurementStatus.QUOTATIONS_ADDED],
  QUOTATIONS_ADDED: [ProcurementStatus.PENDING_COO],
  SENT_TO_DI: [],
  VERIFIED_BY_DI: [],
  PENDING_COO: [
    ProcurementStatus.APPROVED_BY_COO,
    ProcurementStatus.QUOTATIONS_ADDED,
  ],
  APPROVED_BY_COO: [ProcurementStatus.PURCHASED],
  PURCHASED: [],
  HANDED_OVER: [],
  REJECTED: [ProcurementStatus.QUOTATIONS_ADDED],
};

function allowedTransitions(
  category: AssetCategory,
  status: ProcurementStatus,
): ProcurementStatus[] {
  return category === AssetCategory.NON_IT
    ? ALLOWED_NON_IT[status]
    : ALLOWED_IT[status];
}

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateProcurementDto) {
    const category =
      dto.category ??
      (dto.actorRole === Role.ADMIN_LOGISTICS
        ? AssetCategory.NON_IT
        : AssetCategory.IT);

    if (category === AssetCategory.IT) {
      this.assertDi(dto.actorRole);
    } else if (dto.actorRole !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only Admin & Logistics can create Non-IT procurement requests',
      );
    }

    const actor = await this.requireUser(dto.actorUserId);
    await this.requireUser(dto.requestedById);
    if (category === AssetCategory.IT) {
      await this.assertTicket(dto.linkedTicketId, true);
    } else if (dto.linkedTicketId) {
      throw new BadRequestException(
        'Non-IT procurement requests cannot link a helpdesk ticket',
      );
    }

    const request = await this.prisma.procurementRequest.create({
      data: {
        requestedById: dto.requestedById,
        linkedTicketId:
          category === AssetCategory.IT ? dto.linkedTicketId || null : null,
        category,
        title: dto.title.trim(),
        description: dto.description.trim(),
        specifications: dto.specifications.trim(),
        quantity: dto.quantity,
      },
      select: requestSelect,
    });

    await this.logActivity({
      procurementRequestId: request.id,
      actorId: actor.id,
      action: 'CREATED',
      message: `${formatPersonName(actor)} created the ${
        category === AssetCategory.NON_IT ? 'Non-IT' : 'IT'
      } request`,
    });

    if (category === AssetCategory.IT) {
      await this.notifyAdmins({
        type: NotificationType.PROCUREMENT_CREATED,
        title: 'New procurement request',
        message: `${formatPersonName(actor)} created “${request.title}” (${STATUS_LABEL.PENDING}).`,
        procurementRequestId: request.id,
        excludeUserId: actor.id,
      });
    }

    return this.findOne(request.id);
  }

  async findAll(query: FindProcurementQueryDto) {
    return this.prisma.procurementRequest.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.requestedById ? { requestedById: query.requestedById } : {}),
        ...(query.linkedTicketId
          ? { linkedTicketId: query.linkedTicketId }
          : {}),
      },
      select: requestListSelect,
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
    this.assertCanComment(dto.actorRole);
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

    await this.logActivity({
      procurementRequestId: requestId,
      actorId: actor.id,
      action: 'COMMENT',
      message: `${formatPersonName(actor)} added a note`,
      metadata: { commentId: comment.id },
    });

    const preview =
      message.length > 120 ? `${message.slice(0, 117).trimEnd()}…` : message;

    const targetRoles: Role[] = [Role.ADMIN_LOGISTICS];
    if (request.status === ProcurementStatus.PENDING_COO) {
      targetRoles.push(Role.COO);
    }
    const roleUsers = await this.prisma.user.findMany({
      where: {
        role: { in: targetRoles },
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });
    const commentRecipientIds = new Set<string>(roleUsers.map((u) => u.id));
    if (request.requestedById) commentRecipientIds.add(request.requestedById);
    commentRecipientIds.delete(actor.id);
    if (commentRecipientIds.size > 0) {
      await this.notifications.safeCreateMany(
        [...commentRecipientIds].map((userId) => ({
          userId,
          type: NotificationType.PROCUREMENT_COMMENT,
          title: 'Procurement comment',
          message: `${formatPersonName(actor)} on “${request.title}”: ${preview}`,
          procurementRequestId: requestId,
        })),
        { skipEntityCheck: true, context: 'procurement.addComment' },
      );
    }

    return comment;
  }

  async addQuotation(requestId: string, dto: AddQuotationDto) {
    this.assertAdmin(dto.actorRole);
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);
    await this.assertQuotationFile(dto.fileUrl, dto.fileName);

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
      await this.writeActivity(tx, {
        procurementRequestId: requestId,
        actorId: actor.id,
        action: 'QUOTATION_ADDED',
        message: `${formatPersonName(actor)} added a quotation from ${dto.supplierName.trim()}`,
      });

      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async addQuotationsBatch(requestId: string, dto: AddQuotationsBatchDto) {
    this.assertAdmin(dto.actorRole);
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);
    const settings = await this.prisma.systemSettings.findUnique({
      where: { id: 'default' },
      select: { maxDocumentSizeMB: true },
    });
    const maxDocumentSizeMB = settings?.maxDocumentSizeMB ?? 5;
    for (const quote of dto.quotations) {
      await this.assertQuotationFile(
        quote.fileUrl,
        quote.fileName,
        maxDocumentSizeMB,
      );
    }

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
      await this.writeActivity(tx, {
        procurementRequestId: requestId,
        actorId: actor.id,
        action: 'QUOTATION_ADDED',
        message: `${formatPersonName(actor)} added ${dto.quotations.length} quotation(s)`,
      });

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
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    this.assertEditable(request.status);
    await this.requireQuotation(requestId, quotationId);
    if (dto.fileUrl !== undefined) {
      await this.assertQuotationFile(dto.fileUrl, dto.fileName);
    }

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
      await this.writeActivity(tx, {
        procurementRequestId: requestId,
        actorId: actor.id,
        action: 'QUOTATION_UPDATED',
        message: `${formatPersonName(actor)} updated a quotation`,
        metadata: { quotationId },
      });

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
    const actor = await this.requireUser(dto.actorUserId);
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
            cooApprovedById: null,
            cooApprovedAt: null,
            purchasedAt: null,
            handedOverAt: null,
          },
        });
      } else if (request.status === ProcurementStatus.REJECTED) {
        await this.markQuotationsAdded(tx, requestId, request.status);
      }

      await this.writeActivity(tx, {
        procurementRequestId: requestId,
        actorId: actor.id,
        action: 'QUOTATION_REMOVED',
        message: `${formatPersonName(actor)} removed a quotation`,
        metadata: { quotationId },
      });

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
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);

    const isNonIt = request.category === AssetCategory.NON_IT;
    const adminEditable =
      dto.actorRole === Role.ADMIN_LOGISTICS &&
      EDITABLE.includes(request.status) &&
      (isNonIt || request.category === AssetCategory.IT);
    const diSelecting =
      !isNonIt &&
      dto.actorRole === Role.DI &&
      request.status === ProcurementStatus.SENT_TO_DI;

    if (isNonIt && dto.actorRole !== Role.ADMIN_LOGISTICS) {
      throw new ForbiddenException(
        'Only Admin & Logistics can select quotations on Non-IT requests',
      );
    }

    if (!adminEditable && !diSelecting) {
      throw new BadRequestException(
        isNonIt
          ? 'Select a quotation while the Non-IT request is still in draft or quotations-added'
          : 'Quotations can only be selected while Admin is preparing them or after they are sent to DI',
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
      await this.writeActivity(tx, {
        procurementRequestId: requestId,
        actorId: actor.id,
        action: 'QUOTATION_SELECTED',
        message: `${formatPersonName(actor)} selected a quotation`,
        metadata: { quotationId },
      });
      return tx.procurementRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelect,
      });
    });
  }

  async updateStatus(id: string, dto: UpdateProcurementStatusDto) {
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(id);
    const isNonIt = request.category === AssetCategory.NON_IT;

    this.assertStatusActor(dto.actorRole, dto.status, dto, request.category);

    const allowed = allowedTransitions(request.category, request.status);
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot move a ${request.status} request to ${dto.status}`,
      );
    }

    if (dto.status === ProcurementStatus.SENT_TO_DI) {
      if (isNonIt) {
        throw new BadRequestException(
          'Non-IT procurement does not use the Send to DI step',
        );
      }
      const quoteCount = await this.prisma.quotation.count({
        where: { procurementRequestId: id },
      });
      if (quoteCount < 1) {
        throw new BadRequestException(
          'Add at least one quotation before sending to DI',
        );
      }
    }

    if (dto.status === ProcurementStatus.PENDING_COO) {
      if (isNonIt) {
        const quoteCount = await this.prisma.quotation.count({
          where: { procurementRequestId: id },
        });
        if (quoteCount < 1) {
          throw new BadRequestException(
            'Add at least one quotation before sending to COO',
          );
        }
      }
      const selected = await this.prisma.quotation.findFirst({
        where: { procurementRequestId: id, isSelected: true },
        select: { id: true },
      });
      if (!selected) {
        throw new BadRequestException(
          isNonIt
            ? 'Select a quotation before sending to COO'
            : 'Select a quotation before verifying the request',
        );
      }
    }

    if (dto.status === ProcurementStatus.HANDED_OVER && isNonIt) {
      throw new BadRequestException(
        'Non-IT procurement ends at Purchased (Admin stock) — no handover step',
      );
    }

    const isCooReject =
      dto.actorRole === Role.COO &&
      request.status === ProcurementStatus.PENDING_COO &&
      dto.status === ProcurementStatus.QUOTATIONS_ADDED;

    if (dto.status === ProcurementStatus.REJECTED) {
      if (isNonIt) {
        throw new BadRequestException(
          'Non-IT procurement uses COO reject (return to quotations), not DI reject',
        );
      }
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

    if (isCooReject && !dto.rejectionReason?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    if (
      dto.status === ProcurementStatus.APPROVED_BY_COO &&
      dto.actorRole !== Role.COO
    ) {
      throw new ForbiddenException('Only COO can approve procurement');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.procurementRequest.updateMany({
        where: { id, status: request.status },
        data: {
          status: dto.status,
          ...(dto.status === ProcurementStatus.SENT_TO_DI
            ? {
                sentToDiAt: new Date(),
                rejectionReason: null,
                verifiedById: null,
                verifiedAt: null,
                cooApprovedById: null,
                cooApprovedAt: null,
                purchasedAt: null,
                handedOverAt: null,
              }
            : {}),
          ...(dto.status === ProcurementStatus.PENDING_COO
            ? {
                verifiedById: dto.actorUserId,
                verifiedAt: new Date(),
                rejectionReason: null,
                cooApprovedById: null,
                cooApprovedAt: null,
              }
            : {}),
          ...(dto.status === ProcurementStatus.APPROVED_BY_COO
            ? {
                cooApprovedById: dto.actorUserId,
                cooApprovedAt: new Date(),
                rejectionReason: null,
              }
            : {}),
          ...(dto.status === ProcurementStatus.REJECTED
            ? {
                rejectionReason: dto.rejectionReason!.trim(),
                verifiedById: null,
                verifiedAt: null,
                sentToDiAt: null,
                cooApprovedById: null,
                cooApprovedAt: null,
              }
            : {}),
          ...(isCooReject
            ? {
                rejectionReason: dto.rejectionReason!.trim(),
                sentToDiAt: null,
                verifiedById: null,
                verifiedAt: null,
                cooApprovedById: null,
                cooApprovedAt: null,
              }
            : {}),
          ...(dto.status === ProcurementStatus.QUOTATIONS_ADDED && !isCooReject
            ? { rejectionReason: null }
            : {}),
          ...(dto.status === ProcurementStatus.PURCHASED
            ? { purchasedAt: new Date() }
            : {}),
          ...(dto.status === ProcurementStatus.HANDED_OVER
            ? { handedOverAt: new Date() }
            : {}),
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          'Procurement status was changed concurrently; please refresh and try again',
        );
      }
      return tx.procurementRequest.findUniqueOrThrow({
        where: { id },
        select: requestSelect,
      });
    });

    const statusLabel =
      isNonIt && dto.status === ProcurementStatus.PENDING_COO
        ? 'Sent to COO'
        : isNonIt && dto.status === ProcurementStatus.PENDING
          ? 'Draft'
          : STATUS_LABEL[dto.status];

    await this.logActivity({
      procurementRequestId: id,
      actorId: actor.id,
      action: 'STATUS_CHANGE',
      message: `${formatPersonName(actor)} set status to ${statusLabel}${
        dto.rejectionReason?.trim() ? ` — ${dto.rejectionReason.trim()}` : ''
      }`,
      metadata: {
        from: request.status,
        to: dto.status,
        category: request.category,
        rejectionReason: dto.rejectionReason?.trim() || null,
      },
    });

    await this.notifyStatusChange({
      request: updated,
      status: dto.status,
      actorName: formatPersonName(actor),
      actorId: actor.id,
      rejectionReason: dto.rejectionReason?.trim(),
      isCooReject,
      category: request.category,
    });

    return this.findOne(id);
  }

  private async notifyStatusChange(input: {
    request: { id: string; title: string; requestedById: string };
    status: ProcurementStatus;
    actorName: string;
    actorId: string;
    rejectionReason?: string;
    isCooReject?: boolean;
    category?: AssetCategory;
  }) {
    const isNonIt = input.category === AssetCategory.NON_IT;
    const label =
      isNonIt && input.status === ProcurementStatus.PENDING_COO
        ? 'Sent to COO'
        : STATUS_LABEL[input.status];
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

    if (input.status === ProcurementStatus.PENDING_COO) {
      await this.notifyCoos({
        type: NotificationType.PROCUREMENT_PENDING_COO,
        title: 'Procurement awaiting COO approval',
        message: isNonIt
          ? `${base}. Admin selected a Non-IT quotation — please approve or reject.`
          : `${base}. DI verified the quotation — please approve or reject.`,
        procurementRequestId: input.request.id,
        excludeUserId: input.actorId,
      });
      return;
    }

    if (input.status === ProcurementStatus.APPROVED_BY_COO) {
      await this.notifyAdmins({
        type: NotificationType.PROCUREMENT_COO_APPROVED,
        title: 'COO approved procurement',
        message: isNonIt
          ? `${base}. Mark as purchased to add to Admin stock.`
          : `${base}. You can proceed to purchase.`,
        procurementRequestId: input.request.id,
        excludeUserId: input.actorId,
      });
      await this.notifyFinanceAndCfo({
        type: NotificationType.PROCUREMENT_COO_APPROVED,
        title: 'COO approved procurement',
        message: `${base}. View-only record for Finance / CFO.`,
        procurementRequestId: input.request.id,
        excludeUserId: input.actorId,
      });
      if (!isNonIt && input.request.requestedById !== input.actorId) {
        await this.notifications.create({
          userId: input.request.requestedById,
          type: NotificationType.PROCUREMENT_COO_APPROVED,
          title: 'COO approved IT procurement',
          message: `${base}. Approved by COO — Admin & Logistics can now proceed with purchase.`,
          procurementRequestId: input.request.id,
        });
      }
      return;
    }

    if (input.isCooReject) {
      const reason = input.rejectionReason
        ? ` Reason: ${input.rejectionReason}`
        : '';
      const admins = await this.prisma.user.findMany({
        where: {
          role: Role.ADMIN_LOGISTICS,
          status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        },
        select: { id: true },
      });
      const recipientIds = new Set<string>(admins.map((a) => a.id));
      if (input.request.requestedById) {
        recipientIds.add(input.request.requestedById);
      }
      recipientIds.delete(input.actorId);
      if (recipientIds.size > 0) {
        await this.notifications.safeCreateMany(
          [...recipientIds].map((userId) => ({
            userId,
            type: NotificationType.PROCUREMENT_COO_REJECTED,
            title: 'COO rejected procurement',
            message: `${base}.${reason}`,
            procurementRequestId: input.request.id,
          })),
          { skipEntityCheck: true, context: 'procurement.cooReject' },
        );
      }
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
      if (isNonIt) {
        // Admin stock terminal — requester is usually Admin; skip self-noise.
        if (input.request.requestedById !== input.actorId) {
          await this.notifications.create({
            userId: input.request.requestedById,
            type: NotificationType.PROCUREMENT_PURCHASED,
            title: 'Non-IT purchase complete',
            message: `${base}. Item is in Admin stock.`,
            procurementRequestId: input.request.id,
          });
        }
        return;
      }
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
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });

    await this.notifications.createMany(
      admins
        .filter((admin) => admin.id !== input.excludeUserId)
        .map((admin) => ({
          userId: admin.id,
          type: input.type,
          title: input.title,
          message: input.message,
          procurementRequestId: input.procurementRequestId,
        })),
    );
  }

  private async notifyCoos(input: {
    type: NotificationType;
    title: string;
    message: string;
    procurementRequestId: string;
    excludeUserId?: string;
  }) {
    const coos = await this.prisma.user.findMany({
      where: {
        role: Role.COO,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });

    await this.notifications.createMany(
      coos
        .filter((coo) => coo.id !== input.excludeUserId)
        .map((coo) => ({
          userId: coo.id,
          type: input.type,
          title: input.title,
          message: input.message,
          procurementRequestId: input.procurementRequestId,
        })),
    );
  }

  private async notifyFinanceAndCfo(input: {
    type: NotificationType;
    title: string;
    message: string;
    procurementRequestId: string;
    excludeUserId?: string;
  }) {
    const recipients = await this.prisma.user.findMany({
      where: {
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        OR: [
          { role: Role.CFO },
          {
            role: Role.HOD,
            department: {
              name: { equals: 'Finance', mode: 'insensitive' },
            },
          },
        ],
      },
      select: { id: true },
    });

    await this.notifications.createMany(
      recipients
        .filter((user) => user.id !== input.excludeUserId)
        .map((user) => ({
          userId: user.id,
          type: input.type,
          title: input.title,
          message: input.message,
          procurementRequestId: input.procurementRequestId,
        })),
    );
  }

  private async logActivity(input: {
    procurementRequestId: string;
    actorId?: string | null;
    action: string;
    message: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    await this.prisma.procurementActivity.create({
      data: {
        procurementRequestId: input.procurementRequestId,
        actorId: input.actorId ?? null,
        action: input.action,
        message: input.message,
        metadata: input.metadata ?? Prisma.JsonNull,
      },
    });
  }

  private async writeActivity(
    tx: Prisma.TransactionClient,
    input: {
      procurementRequestId: string;
      actorId?: string | null;
      action: string;
      message: string;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    await tx.procurementActivity.create({
      data: {
        procurementRequestId: input.procurementRequestId,
        actorId: input.actorId ?? null,
        action: input.action,
        message: input.message,
        metadata: input.metadata ?? Prisma.JsonNull,
      },
    });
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
          cooApprovedById: null,
          cooApprovedAt: null,
          purchasedAt: null,
          handedOverAt: null,
        },
      });
    }
  }

  private async assertQuotationFile(
    fileUrl?: string | null,
    fileName?: string | null,
    maxDocumentSizeMB?: number,
  ) {
    const url = fileUrl?.trim();
    if (!url) return;
    let resolvedMaxMB = maxDocumentSizeMB;
    if (resolvedMaxMB === undefined) {
      const settings = await this.prisma.systemSettings.findUnique({
        where: { id: 'default' },
        select: { maxDocumentSizeMB: true },
      });
      resolvedMaxMB = settings?.maxDocumentSizeMB ?? 5;
    }
    await assertUpload({
      kind: 'document',
      fileName: fileName?.trim() || 'quotation.pdf',
      dataUrl: url,
      maxSizeMB: resolvedMaxMB,
    });
    const parsed = parseDataUrl(url);
    if (parsed?.mime && parsed.mime !== 'application/pdf') {
      throw new BadRequestException('Quotation file must be a PDF');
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

  private assertCoo(role: Role) {
    if (role !== Role.COO) {
      throw new ForbiddenException(
        'Only COO can approve or reject at this step',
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

  private assertCanComment(role: Role) {
    if (
      role !== Role.DI &&
      role !== Role.ADMIN_LOGISTICS &&
      role !== Role.COO
    ) {
      throw new ForbiddenException(
        'Only DI, Admin & Logistics, or COO can comment on procurement',
      );
    }
  }

  private assertStatusActor(
    role: Role,
    status: ProcurementStatus,
    dto: UpdateProcurementStatusDto,
    category: AssetCategory,
  ) {
    if (status === ProcurementStatus.PENDING_COO) {
      if (category === AssetCategory.NON_IT) {
        this.assertAdmin(role);
      } else {
        this.assertDi(role);
      }
      return;
    }
    if (status === ProcurementStatus.APPROVED_BY_COO) {
      this.assertCoo(role);
      return;
    }
    if (status === ProcurementStatus.QUOTATIONS_ADDED && role === Role.COO) {
      this.assertCoo(role);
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
    void dto;
    this.assertProcurementActor(role);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
      },
    });
    if (!user) {
      throw new BadRequestException('Staff member not found');
    }
    return user;
  }

  private async requireRequest(id: string) {
    const request = await this.prisma.procurementRequest.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        title: true,
        requestedById: true,
        category: true,
      },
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
