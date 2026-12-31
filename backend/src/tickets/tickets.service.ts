import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  Prisma,
  Role,
  TicketPriority,
  TicketStatus,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { formatPersonName } from '../common/person-name';
import { assertTicketAttachment } from '../files/file-policy';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { CreateTicketFeedbackDto } from './dto/create-ticket-feedback.dto';
import { CreateTicketMessageDto } from './dto/create-ticket-message.dto';
import { FindAvailableStaffQueryDto } from './dto/find-available-staff-query.dto';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto';
import { UpdateSolvingTypeDto } from './dto/update-solving-type.dto';
import { UpdateTicketPriorityDto } from './dto/update-ticket-priority.dto';
import { UpdateTicketQueueDto } from './dto/update-ticket-queue.dto';
import { UpdateTicketStatusDto } from './dto/update-ticket-status.dto';
import { isQueuedStatus, TicketQueueService } from './ticket-queue';

const OPENER_ROLES = new Set<Role>([
  Role.EMPLOYEE,
  Role.HOD,
  Role.DEPUTY_HOD,
  Role.COO,
  Role.CEO,
  Role.CFO,
  Role.CAO,
  Role.HR,
  Role.ADMIN_LOGISTICS,
]);

const ACTIVE_STATUSES: TicketStatus[] = [
  TicketStatus.OPEN,
  TicketStatus.IN_PROGRESS,
  TicketStatus.REOPENED,
];

const NEXT_STATUS: Partial<Record<TicketStatus, TicketStatus>> = {
  OPEN: TicketStatus.IN_PROGRESS,
  REOPENED: TicketStatus.IN_PROGRESS,
  IN_PROGRESS: TicketStatus.RESOLVED,
};

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const personSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  email: true,
  employeeId: true,
  role: true,
  department: {
    select: { id: true, name: true, code: true },
  },
} satisfies Prisma.UserSelect;

const chatPersonSelect = {
  ...personSelect,
  profileImageUrl: true,
} satisfies Prisma.UserSelect;

const ticketListSelect = {
  id: true,
  ticketNo: true,
  title: true,
  description: true,
  category: true,
  priority: true,
  status: true,
  solvingType: true,
  attachmentFileName: true,
  createdById: true,
  queueNumber: true,
  queueDate: true,
  createdAt: true,
  updatedAt: true,
  closedAt: true,
  createdBy: { select: personSelect },
  assignees: {
    orderBy: { assignedAt: 'asc' },
    select: { user: { select: personSelect } },
  },
  feedback: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      issueFixed: true,
      rating: true,
      comment: true,
      createdAt: true,
    },
  },
  _count: { select: { messages: true } },
  messages: {
    take: 1,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      body: true,
      createdAt: true,
      senderId: true,
      sender: {
        select: { id: true, fullName: true, firstName: true, lastName: true },
      },
    },
  },
} satisfies Prisma.TicketSelect;

const ticketDetailSelect = {
  ...ticketListSelect,
  createdBy: {
    select: { ...personSelect, supervisorId: true, departmentId: true },
  },
  attachmentUrl: true,
  messages: {
    select: {
      id: true,
      body: true,
      createdAt: true,
      senderId: true,
      sender: { select: chatPersonSelect },
    },
    orderBy: { createdAt: 'asc' },
    take: 300,
  },
  readStates: {
    select: { userId: true, lastReadAt: true },
  },
  feedback: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      issueFixed: true,
      rating: true,
      comment: true,
      createdAt: true,
      submittedById: true,
    },
  },
  repairRecords: {
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      status: true,
      repairType: true,
      faultDescription: true,
      asset: {
        select: { id: true, assetCode: true, name: true, category: true },
      },
    },
  },
  procurementRequests: {
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      title: true,
      status: true,
      category: true,
      quantity: true,
    },
  },
} satisfies Prisma.TicketSelect;

type TicketWithAssignees = {
  id: string;
  createdById: string;
  createdBy?: {
    supervisorId?: string | null;
    departmentId?: string | null;
    department?: { id: string } | null;
  };
  assignees: Array<{ user: { id: string } }>;
};

type LiveTicket = {
  id: string;
  ticketNo: string;
  title: string;
  status: string;
  priority: string;
  queueNumber: number | null;
  createdById: string;
  updatedAt: Date | string;
  assignees: Array<{ id: string }>;
  messages?: Array<{
    id: string;
    body: string;
    createdAt: Date | string;
    senderId: string;
    sender: {
      id: string;
      fullName: string;
      email?: string;
      employeeId?: string | null;
      role?: string;
      department?: { id: string; name: string; code: string | null } | null;
      profileImageUrl?: string | null;
    };
  }>;
};

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly queue: TicketQueueService,
    private readonly realtime: NotificationsGateway,
  ) {}

  async create(dto: CreateTicketDto) {
    if (!OPENER_ROLES.has(dto.actorRole)) {
      throw new ForbiddenException(
        'Only employees, HOD, HR, and Admin & Logistics can raise tickets',
      );
    }

    const opener = await this.prisma.user.findUnique({
      where: { id: dto.createdById },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
        supervisorId: true,
        departmentId: true,
      },
    });
    if (!opener) {
      throw new BadRequestException('Staff member not found');
    }

    if (dto.attachmentUrl || dto.attachmentFileName) {
      const limits = await this.settings.getUploadLimits();
      await assertTicketAttachment({
        fileName: dto.attachmentFileName,
        dataUrl: dto.attachmentUrl,
        maxSizeMB: Math.max(limits.maxPhotoSizeMB, limits.maxDocumentSizeMB),
      });
      if (!dto.attachmentFileName) {
        throw new BadRequestException('Attachment file name is required');
      }
    }

    const ticketNo = await this.nextTicketNo();

    const { createdId, queueNotices } = await this.prisma.$transaction(
      async (tx) => {
        const resetNotices = await this.queue.resetIfNeeded(tx);
        const created = await tx.ticket.create({
          data: {
            ticketNo,
            title: dto.title.trim(),
            description: dto.description.trim(),
            category: dto.category,
            priority: dto.priority ?? TicketPriority.MEDIUM,
            status: TicketStatus.OPEN,
            attachmentUrl: dto.attachmentUrl,
            attachmentFileName: dto.attachmentFileName,
            createdById: opener.id,
          },
          select: { id: true },
        });
        const enqueued = await this.queue.enqueueNew(tx, created.id);
        return {
          createdId: created.id,
          queueNotices: [...resetNotices, ...enqueued.notifications],
        };
      },
    );
    this.notifications.emitLive(queueNotices);

    const ticket = await this.prisma.ticket.findUniqueOrThrow({
      where: { id: createdId },
      select: ticketDetailSelect,
    });

    const recipientIds = new Set<string>();
    const diUsers = await this.prisma.user.findMany({
      where: {
        role: Role.DI,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        id: { not: opener.id },
      },
      select: { id: true },
    });
    for (const di of diUsers) recipientIds.add(di.id);

    if (opener.role === Role.EMPLOYEE) {
      const supervisorId =
        opener.supervisorId ??
        (await findActiveDepartmentHodId(
          this.prisma,
          opener.departmentId,
          opener.id,
        ));
      if (supervisorId && supervisorId !== opener.id) {
        recipientIds.add(supervisorId);
      }
    }

    if (recipientIds.size > 0) {
      await this.notifications.createMany(
        [...recipientIds].map((userId) => ({
          userId,
          type: NotificationType.TICKET_OPENED,
          title: 'New IT ticket opened',
          message: `${formatPersonName(opener)} raised “${ticket.title}” (${ticket.ticketNo}). Status: Open.`,
          ticketId: ticket.id,
        })),
      );
    }

    return this.publish(this.withChatMeta(ticket, opener.id), 'ticket.created');
  }

  async findAll(query: FindTicketsQueryDto) {
    await this.queue.ensureFresh();
    const actor = await this.requireActor(query.actorUserId);
    const where: Prisma.TicketWhereInput = {};

    if (query.actorRole === Role.DI) {
      if (query.status) where.status = query.status;
    } else {
      where.OR = [
        { createdById: actor.id },
        { assignees: { some: { userId: actor.id } } },
      ];
      if (query.status) where.status = query.status;
    }

    if (query.priority) where.priority = query.priority;
    if (query.category) where.category = query.category;

    const sort =
      query.sort ??
      (query.actorRole === Role.DI ? 'queueNumber' : 'queueNumber');
    const order = query.order ?? (sort === 'createdAt' ? 'desc' : 'asc');

    if (
      (query.page !== undefined || query.limit !== undefined) &&
      (sort === 'createdAt' || sort === 'queueNumber')
    ) {
      const page = Math.max(1, query.page ?? 1);
      const limit = Math.min(100, Math.max(1, query.limit ?? 20));
      const orderBy: Prisma.TicketOrderByWithRelationInput[] =
        sort === 'createdAt'
          ? [{ createdAt: order }]
          : [
              { queueNumber: { sort: order, nulls: 'last' } },
              { createdAt: 'asc' },
            ];
      const [total, slice] = await Promise.all([
        this.prisma.ticket.count({ where }),
        this.prisma.ticket.findMany({
          where,
          select: ticketListSelect,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      const items = await this.withChatMetaMany(slice, actor.id);
      return {
        items,
        total,
        page,
        limit,
        pageCount: Math.max(1, Math.ceil(total / limit)),
      };
    }

    const tickets = await this.prisma.ticket.findMany({
      where,
      select: ticketListSelect,
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });

    const sorted = [...tickets].sort((a, b) => {
      if (sort === 'createdAt') {
        return (
          (a.createdAt.getTime() - b.createdAt.getTime()) *
          (order === 'asc' ? 1 : -1)
        );
      }
      if (sort === 'queueNumber') {
        const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
        const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
        if (aNum !== bNum) {
          return (aNum - bNum) * (order === 'asc' ? 1 : -1);
        }
        return a.createdAt.getTime() - b.createdAt.getTime();
      }
      const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (byPriority !== 0) {
        return order === 'desc' ? -byPriority : byPriority;
      }
      return (a.queueNumber ?? 9999) - (b.queueNumber ?? 9999);
    });

    if (query.page !== undefined || query.limit !== undefined) {
      const page = Math.max(1, query.page ?? 1);
      const limit = Math.min(100, Math.max(1, query.limit ?? 20));
      const total = sorted.length;
      const slice = sorted.slice((page - 1) * limit, page * limit);
      const items = await this.withChatMetaMany(slice, actor.id);
      return {
        items,
        total,
        page,
        limit,
        pageCount: Math.max(1, Math.ceil(total / limit)),
      };
    }

    return this.withChatMetaMany(sorted, actor.id);
  }

  async board(actorUserId: string) {
    await this.requireActor(actorUserId);
    const tickets = await this.prisma.ticket.findMany({
      where: { status: { in: ACTIVE_STATUSES } },
      select: {
        id: true,
        ticketNo: true,
        title: true,
        status: true,
        priority: true,
        solvingType: true,
        createdById: true,
        createdAt: true,
        createdBy: {
          select: {
            department: { select: { name: true, code: true } },
          },
        },
      },
    });

    return [...tickets]
      .sort((a, b) => {
        const byPriority =
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (byPriority !== 0) return byPriority;
        return b.createdAt.getTime() - a.createdAt.getTime();
      })
      .map((ticket) => ({
        id: ticket.id,
        ticketNo: ticket.ticketNo,
        title: ticket.title,
        status: ticket.status,
        priority: ticket.priority,
        solvingType: ticket.solvingType,
        createdById: ticket.createdById,
        department: ticket.createdBy.department?.name ?? '—',
      }));
  }

  async availableStaff(query: FindAvailableStaffQueryDto) {
    if (query.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can view available technicians');
    }
    await this.requireActor(query.actorUserId);

    const departmentId = await this.diDepartmentId();
    if (!departmentId) {
      return { available: [], assigned: [] };
    }

    const staff = await this.prisma.user.findMany({
      where: {
        departmentId,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: personSelect,
      orderBy: { fullName: 'asc' },
    });

    const busyIds = await this.busyAssigneeIds(query.ticketId);
    const assigned = query.ticketId
      ? await this.prisma.ticketAssignee.findMany({
          where: { ticketId: query.ticketId },
          select: { user: { select: personSelect } },
          orderBy: { assignedAt: 'asc' },
        })
      : [];

    const assignedIds = new Set(assigned.map((row) => row.user.id));
    return {
      available: staff.filter(
        (person) => !busyIds.has(person.id) && !assignedIds.has(person.id),
      ),
      assigned: assigned.map((row) => row.user),
    };
  }

  async findOne(id: string, actorUserId: string, actorRole: Role) {
    await this.queue.ensureFresh();
    const actor = await this.requireActor(actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: ticketDetailSelect,
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    this.assertCanAccess(ticket, actor.id, actorRole, actor.departmentId);
    return this.withChatMeta(ticket, actor.id);
  }

  async markRead(id: string, actorUserId: string, actorRole: Role) {
    const actor = await this.requireActor(actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        createdById: true,
        createdBy: { select: { supervisorId: true, departmentId: true } },
        assignees: { select: { user: { select: { id: true } } } },
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    this.assertCanAccess(ticket, actor.id, actorRole, actor.departmentId);
    await this.touchReadState(ticket.id, actor.id);
    return this.findOne(ticket.id, actor.id, actorRole);
  }

  async updateStatus(id: string, dto: UpdateTicketStatusDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can update ticket status');
    }

    const actor = await this.requireActor(dto.actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        createdById: true,
        ticketNo: true,
        title: true,
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    this.assertForwardStatus(ticket.status, dto.status);

    const { updated, queueNotices } = await this.prisma.$transaction(
      async (tx) => {
        const row = await tx.ticket.update({
          where: { id },
          data: {
            status: dto.status,
            closedAt: null,
          },
          select: { id: true },
        });
        const notices =
          dto.status === TicketStatus.RESOLVED
            ? await this.queue.leaveQueue(tx, row.id)
            : [];
        const detail = await tx.ticket.findUniqueOrThrow({
          where: { id: row.id },
          select: ticketDetailSelect,
        });
        return { updated: detail, queueNotices: notices };
      },
    );
    this.notifications.emitLive(queueNotices);

    if (dto.status === TicketStatus.IN_PROGRESS) {
      await this.notifications.create({
        userId: ticket.createdById,
        type: NotificationType.TICKET_IN_PROGRESS,
        title: 'Your ticket is now In Progress 🚀',
        message: `DI has started work on “${ticket.title}” (${ticket.ticketNo}).`,
        ticketId: ticket.id,
      });
    }

    if (dto.status === TicketStatus.RESOLVED) {
      await this.notifications.create({
        userId: ticket.createdById,
        type: NotificationType.TICKET_RESOLVED,
        title: 'Your ticket has been resolved. Please give your feedback 📝',
        message: `“${ticket.title}” (${ticket.ticketNo}) is waiting for your Yes/No confirmation.`,
        ticketId: ticket.id,
      });
    }

    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.updated');
  }

  async updatePriority(id: string, dto: UpdateTicketPriorityDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can set ticket priority');
    }
    const actor = await this.requireActor(dto.actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException('Closed tickets cannot change priority');
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: { priority: dto.priority },
      select: ticketDetailSelect,
    });
    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.updated');
  }

  async updateQueueNumber(id: string, dto: UpdateTicketQueueDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can change queue numbers');
    }
    const actor = await this.requireActor(dto.actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (!isQueuedStatus(ticket.status)) {
      throw new BadRequestException(
        'Only open, in-progress, or reopened tickets are in the queue',
      );
    }

    const queueNotices = await this.prisma.$transaction(async (tx) => {
      const moved = await this.queue.moveTo(tx, ticket.id, dto.queueNumber);
      return moved.notifications;
    });
    this.notifications.emitLive(queueNotices);

    const updated = await this.prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: ticketDetailSelect,
    });
    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.updated');
  }

  async assign(id: string, dto: AssignTicketDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can assign technicians');
    }
    const actor = await this.requireActor(dto.actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        assignees: { select: { userId: true } },
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException('Closed tickets cannot change assignees');
    }

    const uniqueIds = [...new Set(dto.assigneeIds)];
    const departmentId = await this.diDepartmentId();
    if (!departmentId) {
      throw new BadRequestException(
        'Digital Infrastructure department is not configured',
      );
    }

    if (uniqueIds.length > 0) {
      const staff = await this.prisma.user.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          departmentId: true,
          status: true,
          fullName: true,
          firstName: true,
          lastName: true,
        },
      });
      if (staff.length !== uniqueIds.length) {
        throw new BadRequestException(
          'One or more staff members were not found',
        );
      }
      for (const person of staff) {
        if (person.departmentId !== departmentId) {
          throw new BadRequestException(
            `${formatPersonName(person)} is not in the Digital Infrastructure department`,
          );
        }
        if (
          person.status === 'RESIGNED' ||
          person.status === 'TERMINATED' ||
          person.status === 'DISMISSED'
        ) {
          throw new BadRequestException(
            `${formatPersonName(person)} is not an active staff member`,
          );
        }
      }
    }

    const busyIds = await this.busyAssigneeIds(ticket.id);
    const currentIds = new Set(ticket.assignees.map((row) => row.userId));
    for (const userId of uniqueIds) {
      if (busyIds.has(userId) && !currentIds.has(userId)) {
        throw new BadRequestException(
          'That technician is already assigned to an active ticket',
        );
      }
    }

    await this.prisma.$transaction([
      this.prisma.ticketAssignee.deleteMany({
        where: { ticketId: ticket.id, userId: { notIn: uniqueIds } },
      }),
      ...uniqueIds
        .filter((userId) => !currentIds.has(userId))
        .map((userId) =>
          this.prisma.ticketAssignee.create({
            data: { ticketId: ticket.id, userId },
          }),
        ),
    ]);

    const addedIds = uniqueIds.filter((userId) => !currentIds.has(userId));

    const updated = await this.prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: ticketDetailSelect,
    });
    const notifyAssigned = addedIds.filter((userId) => userId !== actor.id);
    if (notifyAssigned.length > 0) {
      await this.notifications.safeCreateMany(
        notifyAssigned.map((userId) => ({
          userId,
          type: NotificationType.TICKET_ASSIGNED,
          title: 'Assigned to IT ticket',
          message: `${formatPersonName(actor)} assigned you to “${updated.title}” (${updated.ticketNo}).`,
          ticketId: updated.id,
        })),
        { skipEntityCheck: true, context: 'tickets.assign' },
      );
    }
    return this.publish(
      this.withChatMeta(updated, actor.id),
      'ticket.updated',
      {
        assignedIds: addedIds,
      },
    );
  }

  async updateSolvingType(id: string, dto: UpdateSolvingTypeDto) {
    if (dto.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can set solving type');
    }
    const actor = await this.requireActor(dto.actorUserId);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException(
        'Closed tickets cannot change solving type',
      );
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: { solvingType: dto.solvingType },
      select: ticketDetailSelect,
    });
    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.updated');
  }

  async addMessage(id: string, dto: CreateTicketMessageDto) {
    const actor = await this.requireActor(dto.senderId);
    if (actor.id !== dto.senderId) {
      throw new ForbiddenException(
        'Sender does not match the signed-in staff member',
      );
    }

    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        createdById: true,
        status: true,
        assignees: { select: { user: { select: { id: true } } } },
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    this.assertCanChat(ticket, actor.id, dto.actorRole);

    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException(
        'Closed tickets cannot receive new messages',
      );
    }

    const body = dto.body.trim();
    await this.prisma.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: actor.id,
        body,
      },
    });
    await this.touchReadState(ticket.id, actor.id);

    const updated = await this.prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: ticketDetailSelect,
    });

    const msgRecipientIds = new Set<string>([
      ticket.createdById,
      ...ticket.assignees.map((a) => a.user.id),
    ]);
    // If opener replies on an unassigned ticket (or any reply from non-DI), notify active DI admins
    if (dto.actorRole !== Role.DI) {
      const diAdmins = await this.prisma.user.findMany({
        where: {
          role: Role.DI,
          status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        },
        select: { id: true },
      });
      for (const di of diAdmins) msgRecipientIds.add(di.id);
    }
    msgRecipientIds.delete(actor.id);
    if (msgRecipientIds.size > 0) {
      const preview =
        body.length > 120 ? `${body.slice(0, 117).trimEnd()}…` : body;
      await this.notifications.safeCreateMany(
        [...msgRecipientIds].map((userId) => ({
          userId,
          type: NotificationType.TICKET_MESSAGE,
          title: `New reply · ${updated.ticketNo}`,
          message: `${formatPersonName(actor)} on “${updated.title}”: ${preview}`,
          ticketId: updated.id,
        })),
        { skipEntityCheck: true, context: 'tickets.addMessage' },
      );
    }

    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.message');
  }

  async addFeedback(id: string, dto: CreateTicketFeedbackDto) {
    const actor = await this.requireActor(dto.submittedById);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        ticketNo: true,
        title: true,
        status: true,
        createdById: true,
        createdBy: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
            role: true,
            supervisorId: true,
            departmentId: true,
          },
        },
        assignees: { select: { userId: true } },
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (ticket.createdById !== actor.id) {
      throw new ForbiddenException(
        'Only the ticket opener can submit feedback',
      );
    }
    if (ticket.status !== TicketStatus.RESOLVED) {
      throw new BadRequestException(
        'Feedback is only collected after a ticket is resolved',
      );
    }

    const closing = dto.issueFixed;
    const nextStatus = closing ? TicketStatus.CLOSED : TicketStatus.REOPENED;

    const queueNotices = await this.prisma.$transaction(async (tx) => {
      await tx.ticketFeedback.create({
        data: {
          ticketId: ticket.id,
          submittedById: actor.id,
          issueFixed: dto.issueFixed,
          rating: dto.rating,
          comment: dto.comment?.trim() || null,
        },
      });
      await tx.ticket.update({
        where: { id: ticket.id },
        data: {
          status: nextStatus,
          closedAt: closing ? new Date() : null,
        },
      });
      if (closing) {
        return this.queue.leaveQueue(tx, ticket.id);
      }
      const enqueued = await this.queue.enqueueNew(tx, ticket.id);
      return enqueued.notifications;
    });
    this.notifications.emitLive(queueNotices);

    const diAdmins = await this.prisma.user.findMany({
      where: {
        role: Role.DI,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });
    const supervisorId =
      ticket.createdBy.role === Role.EMPLOYEE
        ? (ticket.createdBy.supervisorId ??
          (await findActiveDepartmentHodId(
            this.prisma,
            ticket.createdBy.departmentId,
            ticket.createdBy.id,
          )))
        : null;

    if (closing) {
      const closeRecipients = new Set<string>([
        ...ticket.assignees.map((a) => a.userId),
        ...diAdmins.map((d) => d.id),
      ]);
      if (supervisorId) closeRecipients.add(supervisorId);
      closeRecipients.delete(actor.id);
      if (closeRecipients.size > 0) {
        await this.notifications.safeCreateMany(
          [...closeRecipients].map((userId) => ({
            userId,
            type: NotificationType.TICKET_CLOSED,
            title: 'IT ticket closed',
            message: `${formatPersonName(ticket.createdBy)}’s ticket “${ticket.title}” (${ticket.ticketNo}) is now Closed.`,
            ticketId: ticket.id,
          })),
          { skipEntityCheck: true, context: 'tickets.closeFeedback' },
        );
      }
    } else {
      const reopenRecipients = new Set<string>([
        ...ticket.assignees.map((a) => a.userId),
        ...diAdmins.map((d) => d.id),
      ]);
      if (supervisorId) reopenRecipients.add(supervisorId);
      reopenRecipients.delete(actor.id);
      if (reopenRecipients.size > 0) {
        await this.notifications.safeCreateMany(
          [...reopenRecipients].map((userId) => ({
            userId,
            type: NotificationType.TICKET_REOPENED,
            title: 'IT ticket reopened',
            message: `${formatPersonName(ticket.createdBy)} reported “${ticket.title}” (${ticket.ticketNo}) is not fixed. Status: Reopened.`,
            ticketId: ticket.id,
          })),
          { skipEntityCheck: true, context: 'tickets.reopenFeedback' },
        );
      }
    }

    const updated = await this.prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: ticketDetailSelect,
    });
    return this.publish(this.withChatMeta(updated, actor.id), 'ticket.updated');
  }

  async queueSummary(actorUserId: string, actorRole: Role) {
    if (actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can view the ticket queue summary');
    }
    await this.requireActor(actorUserId);

    const grouped = await this.prisma.ticket.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const countFor = (status: TicketStatus) =>
      grouped.find((row) => row.status === status)?._count._all ?? 0;
    const open = countFor(TicketStatus.OPEN);
    const inProgress = countFor(TicketStatus.IN_PROGRESS);
    const resolved = countFor(TicketStatus.RESOLVED);
    const reopened = countFor(TicketStatus.REOPENED);
    const closed = countFor(TicketStatus.CLOSED);

    return {
      open,
      inProgress,
      resolved,
      reopened,
      closed,
      active: open + inProgress + reopened,
    };
  }

  private async diDepartmentId() {
    const department = await this.prisma.department.findFirst({
      where: { OR: [{ code: 'DI' }, { name: 'Digital Infrastructure' }] },
      select: { id: true },
    });
    return department?.id ?? null;
  }

  private async busyAssigneeIds(exceptTicketId?: string) {
    const rows = await this.prisma.ticketAssignee.findMany({
      where: {
        ticket: {
          status: { in: ACTIVE_STATUSES },
          ...(exceptTicketId ? { id: { not: exceptTicketId } } : {}),
        },
      },
      select: { userId: true },
    });
    return new Set(rows.map((row) => row.userId));
  }

  private async touchReadState(ticketId: string, userId: string) {
    await this.prisma.ticketReadState.upsert({
      where: { ticketId_userId: { ticketId, userId } },
      update: { lastReadAt: new Date() },
      create: { ticketId, userId, lastReadAt: new Date() },
    });
  }

  private lastMessageOf(
    messages: Array<{
      id: string;
      body: string;
      createdAt: Date;
      senderId: string;
      sender: {
        id: string;
        fullName: string;
        firstName?: string | null;
        lastName?: string | null;
      };
    }>,
  ) {
    const last = [...messages].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    )[0];
    if (!last) return null;
    return {
      id: last.id,
      body: last.body,
      createdAt: last.createdAt,
      senderId: last.senderId,
      senderName: formatPersonName(last.sender),
    };
  }

  private async unreadCounts(ticketIds: string[], actorId: string) {
    if (ticketIds.length === 0) return new Map<string, number>();

    if (typeof this.prisma.$queryRaw === 'function') {
      const rows = await this.prisma.$queryRaw<
        Array<{ ticketId: string; count: bigint | number }>
      >(Prisma.sql`
        SELECT m."ticketId", COUNT(*)::bigint AS count
        FROM "ticket_messages" m
        LEFT JOIN "ticket_read_states" r
          ON r."ticketId" = m."ticketId"
         AND r."userId" = ${actorId}
        WHERE m."ticketId" = ANY(${ticketIds}::text[])
          AND m."senderId" <> ${actorId}
          AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")
        GROUP BY m."ticketId"
      `);

      const unreadByTicket = new Map<string, number>();
      for (const row of rows) {
        unreadByTicket.set(row.ticketId, Number(row.count));
      }
      return unreadByTicket;
    }

    const [readStates, incoming] = await Promise.all([
      this.prisma.ticketReadState.findMany({
        where: { userId: actorId, ticketId: { in: ticketIds } },
        select: { ticketId: true, lastReadAt: true },
      }),
      this.prisma.ticketMessage.findMany({
        where: { ticketId: { in: ticketIds }, senderId: { not: actorId } },
        select: { ticketId: true, createdAt: true },
      }),
    ]);

    const lastReadByTicket = new Map(
      readStates.map((row) => [row.ticketId, row.lastReadAt]),
    );
    const unreadByTicket = new Map<string, number>();
    for (const message of incoming) {
      const lastRead = lastReadByTicket.get(message.ticketId);
      if (lastRead && message.createdAt <= lastRead) continue;
      unreadByTicket.set(
        message.ticketId,
        (unreadByTicket.get(message.ticketId) ?? 0) + 1,
      );
    }
    return unreadByTicket;
  }

  private flattenAssignees<
    T extends {
      assignees: Array<{ user: { id: string } }>;
      feedback: unknown;
    },
  >(ticket: T) {
    const { assignees, feedback, ...rest } = ticket;
    const latest: unknown = Array.isArray(feedback)
      ? ((feedback as unknown[])[0] ?? null)
      : feedback;
    return {
      ...rest,
      assignees: assignees.map((row) => row.user),
      feedback: latest,
    };
  }

  private async withChatMetaMany<
    T extends {
      id: string;
      queueNumber?: number | null;
      assignees: Array<{ user: { id: string } }>;
      feedback: unknown;
      messages: Array<{
        id: string;
        body: string;
        createdAt: Date;
        senderId: string;
        sender: { id: string; fullName: string };
      }>;
    },
  >(tickets: T[], actorId: string) {
    const unreadByTicket = await this.unreadCounts(
      tickets.map((ticket) => ticket.id),
      actorId,
    );
    return tickets.map((ticket) => {
      const flattened = this.flattenAssignees(ticket);
      const rest = Object.fromEntries(
        Object.entries(flattened).filter(([key]) => key !== 'messages'),
      ) as Omit<typeof flattened, 'messages'>;
      const queueNumber = ticket.queueNumber ?? null;
      const ticketsAhead =
        queueNumber == null ? null : Math.max(0, queueNumber - 1);
      return {
        ...rest,
        unreadCount: unreadByTicket.get(ticket.id) ?? 0,
        lastMessage: this.lastMessageOf(ticket.messages),
        ticketsAhead,
      };
    });
  }

  private counterpartLastReadAt(
    readStates: Array<{ userId: string; lastReadAt: Date }> | undefined,
    actorId: string,
  ) {
    let latest: Date | null = null;
    for (const row of readStates ?? []) {
      if (row.userId === actorId) continue;
      if (!latest || row.lastReadAt > latest) latest = row.lastReadAt;
    }
    return latest;
  }

  private async withChatMeta<
    T extends {
      id: string;
      assignees: Array<{ user: { id: string } }>;
      feedback: unknown;
      messages: Array<{
        id: string;
        body: string;
        createdAt: Date;
        senderId: string;
        sender: { id: string; fullName: string };
      }>;
      readStates?: Array<{ userId: string; lastReadAt: Date }>;
    },
  >(ticket: T, actorId: string) {
    const counterpartLastReadAt = this.counterpartLastReadAt(
      ticket.readStates,
      actorId,
    );
    const [decorated] = await this.withChatMetaMany([ticket], actorId);
    const chronological =
      ticket.messages.length > 1
        ? [...ticket.messages].sort(
            (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
          )
        : ticket.messages;
    const safe = Object.fromEntries(
      Object.entries(decorated).filter(([key]) => key !== 'readStates'),
    ) as Omit<typeof decorated, 'readStates'>;
    return {
      ...safe,
      messages: chronological,
      counterpartLastReadAt,
      lastMessage: this.lastMessageOf(
        [...chronological].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        ),
      ),
    };
  }

  private async publish<T extends LiveTicket>(
    ticketPromise: Promise<T>,
    event: 'ticket.created' | 'ticket.updated' | 'ticket.message',
    options?: { assignedIds?: string[] },
  ): Promise<T> {
    const ticket = await ticketPromise;
    try {
      const diIds = await this.diUserIds();
      const audience = [
        ticket.createdById,
        ...ticket.assignees.map((person) => person.id),
        ...diIds,
      ];
      const payload = this.livePayload(ticket, event);
      this.realtime.emitToUsers(audience, event, payload);
      for (const assigneeId of options?.assignedIds ?? []) {
        this.realtime.emitToUsers([assigneeId], 'ticket.assigned', {
          ...payload,
          assigneeId,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'emit failed';
      this.logger.warn(`Ticket change was not pushed (${event}): ${message}`);
    }
    return ticket;
  }

  private async diUserIds() {
    const rows = await this.prisma.user.findMany({
      where: {
        role: Role.DI,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private livePayload(
    ticket: LiveTicket,
    event: 'ticket.created' | 'ticket.updated' | 'ticket.message',
  ) {
    const updatedAt =
      ticket.updatedAt instanceof Date
        ? ticket.updatedAt.toISOString()
        : ticket.updatedAt;
    const latest = [...(ticket.messages ?? [])]
      .sort((a, b) => {
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return aTime - bTime;
      })
      .at(-1);
    return {
      ticketId: ticket.id,
      ticketNo: ticket.ticketNo,
      title: ticket.title,
      status: ticket.status,
      priority: ticket.priority,
      queueNumber: ticket.queueNumber,
      createdById: ticket.createdById,
      assigneeIds: ticket.assignees.map((person) => person.id),
      updatedAt,
      ...(event === 'ticket.message' && latest
        ? {
            message: {
              id: latest.id,
              body: latest.body,
              createdAt:
                latest.createdAt instanceof Date
                  ? latest.createdAt.toISOString()
                  : latest.createdAt,
              senderId: latest.senderId,
              sender: {
                id: latest.sender.id,
                fullName: latest.sender.fullName,
                email: latest.sender.email ?? '',
                employeeId: latest.sender.employeeId ?? null,
                role: latest.sender.role ?? 'EMPLOYEE',
                department: latest.sender.department ?? null,
                profileImageUrl: latest.sender.profileImageUrl ?? null,
              },
            },
          }
        : {}),
    };
  }

  private async nextTicketNo() {
    if (typeof this.prisma.$queryRaw === 'function') {
      try {
        const rows = await this.prisma.$queryRaw<
          Array<{ seq: bigint | number | string }>
        >`SELECT nextval('ticket_no_seq') AS seq`;
        const seq = Number(rows[0]?.seq ?? 1001);
        if (Number.isFinite(seq) && seq > 0) {
          return `TK-${seq}`;
        }
      } catch {
        // Fallback for fresh local databases where ticket_no_seq has not been initialized yet.
      }
    }
    const latest = await this.prisma.ticket.findMany({
      select: { ticketNo: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const max = latest.reduce((highest, row) => {
      const num = Number.parseInt(row.ticketNo.replace(/\D/g, ''), 10);
      return Number.isFinite(num) && num > highest ? num : highest;
    }, 1000);
    return `TK-${max + 1}`;
  }

  private async requireActor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        departmentId: true,
        fullName: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!user) {
      throw new BadRequestException('Signed-in staff member not found');
    }
    return user;
  }

  private assertCanAccess(
    ticket: TicketWithAssignees,
    actorId: string,
    actorRole: Role,
    actorDepartmentId?: string | null,
  ) {
    if (actorRole === Role.DI || ticket.createdById === actorId) return;
    if (ticket.assignees.some((row) => row.user.id === actorId)) return;
    if (actorRole === Role.HOD) {
      if (ticket.createdBy?.supervisorId === actorId) return;
      const ticketDeptId =
        ticket.createdBy?.departmentId ?? ticket.createdBy?.department?.id;
      if (actorDepartmentId && ticketDeptId === actorDepartmentId) return;
    }
    throw new ForbiddenException('You can only view your own tickets');
  }

  private assertCanChat(
    ticket: TicketWithAssignees,
    actorId: string,
    actorRole: Role,
  ) {
    if (actorRole === Role.DI || ticket.createdById === actorId) return;
    if (ticket.assignees.some((row) => row.user.id === actorId)) return;
    throw new ForbiddenException(
      'Chat is limited to the ticket opener, assigned DI staff, and DI',
    );
  }

  private assertForwardStatus(current: TicketStatus, next: TicketStatus) {
    if (current === TicketStatus.CLOSED) {
      throw new BadRequestException('Closed tickets cannot change status');
    }
    if (current === TicketStatus.RESOLVED) {
      throw new BadRequestException(
        'Resolved tickets wait for opener feedback before they close or reopen',
      );
    }
    if (NEXT_STATUS[current] !== next) {
      throw new BadRequestException(
        'Status must move Open/Reopened → In Progress → Resolved, then opener feedback',
      );
    }
  }
}
