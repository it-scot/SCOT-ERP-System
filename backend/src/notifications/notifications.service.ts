import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';
import { isRealtimeNotification } from './notifications.realtime';

type NotificationClient = Prisma.TransactionClient | PrismaService;

const notificationSelect = {
  id: true,
  userId: true,
  type: true,
  title: true,
  message: true,
  ticketId: true,
  leaveRequestId: true,
  taskId: true,
  interDeptRequestId: true,
  procurementRequestId: true,
  assetDocumentId: true,
  assetId: true,
  policyDocumentId: true,
  onboardingCandidateId: true,
  staffRequestId: true,
  resignationRequestId: true,
  isRead: true,
  createdAt: true,
  ticket: {
    select: {
      id: true,
      ticketNo: true,
      title: true,
      status: true,
    },
  },
  procurementRequest: {
    select: {
      id: true,
      title: true,
      status: true,
    },
  },
} satisfies Prisma.NotificationSelect;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: NotificationsGateway,
  ) {}

  async create(
    data: {
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      ticketId?: string | null;
      leaveRequestId?: string | null;
      taskId?: string | null;
      interDeptRequestId?: string | null;
      procurementRequestId?: string | null;
      assetDocumentId?: string | null;
      assetId?: string | null;
      policyDocumentId?: string | null;
      onboardingCandidateId?: string | null;
      staffRequestId?: string | null;
      resignationRequestId?: string | null;
    },
    db: NotificationClient = this.prisma,
  ) {
    const ticketId = data.ticketId?.trim() || null;
    const leaveRequestId = data.leaveRequestId?.trim() || null;
    const taskId = data.taskId?.trim() || null;
    const interDeptRequestId = data.interDeptRequestId?.trim() || null;
    const procurementRequestId = data.procurementRequestId?.trim() || null;
    const assetDocumentId = data.assetDocumentId?.trim() || null;
    const assetId = data.assetId?.trim() || null;
    const policyDocumentId = data.policyDocumentId?.trim() || null;
    const onboardingCandidateId = data.onboardingCandidateId?.trim() || null;
    const staffRequestId = data.staffRequestId?.trim() || null;
    const resignationRequestId = data.resignationRequestId?.trim() || null;

    if (ticketId) {
      const ticket = await db.ticket.findUnique({
        where: { id: ticketId },
        select: { id: true },
      });
      if (!ticket) {
        return null;
      }
    }

    if (taskId) {
      const task = await db.task.findUnique({
        where: { id: taskId },
        select: { id: true },
      });
      if (!task) {
        return null;
      }
    }

    if (interDeptRequestId) {
      const request = await db.interDeptRequest.findUnique({
        where: { id: interDeptRequestId },
        select: { id: true },
      });
      if (!request) {
        return null;
      }
    }

    if (procurementRequestId) {
      const request = await db.procurementRequest.findUnique({
        where: { id: procurementRequestId },
        select: { id: true },
      });
      if (!request) {
        return null;
      }
    }

    if (assetDocumentId) {
      const document = await db.assetDocument.findUnique({
        where: { id: assetDocumentId },
        select: { id: true },
      });
      if (!document) {
        return null;
      }
    }

    if (assetId) {
      const asset = await db.asset.findUnique({
        where: { id: assetId },
        select: { id: true },
      });
      if (!asset) {
        return null;
      }
    }

    if (policyDocumentId) {
      const policy = await db.policyDocument.findUnique({
        where: { id: policyDocumentId },
        select: { id: true },
      });
      if (!policy) {
        return null;
      }
    }

    if (onboardingCandidateId) {
      const candidate = await db.onboardingCandidate.findUnique({
        where: { id: onboardingCandidateId },
        select: { id: true },
      });
      if (!candidate) {
        return null;
      }
    }

    if (staffRequestId) {
      const request = await db.staffRequest.findUnique({
        where: { id: staffRequestId },
        select: { id: true },
      });
      if (!request) {
        return null;
      }
    }

    if (resignationRequestId) {
      const resignation = await db.resignationRequest.findUnique({
        where: { id: resignationRequestId },
        select: { id: true },
      });
      if (!resignation) {
        return null;
      }
    }

    const created = await db.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        ticketId,
        leaveRequestId,
        taskId,
        interDeptRequestId,
        procurementRequestId,
        assetDocumentId,
        assetId,
        policyDocumentId,
        onboardingCandidateId,
        staffRequestId,
        resignationRequestId,
      },
      select: notificationSelect,
    });

    // A transaction client has not committed yet; callers can push after commit via emitLive().
    if (db === this.prisma) {
      this.emitLive([created]);
    }

    return created;
  }

  /** Push already-committed notification rows live over Socket.IO. */
  emitLive(
    rows: Array<{
      id: string;
      userId: string;
      type: NotificationType;
      createdAt: Date | string;
    }>,
  ) {
    for (const row of rows) {
      if (!isRealtimeNotification(row.type)) continue;
      try {
        this.realtime.emitCreated(row);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'emit failed';
        this.logger.warn(
          `Saved notification ${row.id} was not pushed: ${message}`,
        );
      }
    }
  }

  /**
   * One insert for many recipients. Related ids are checked once, not once per person.
   */
  async createMany(
    items: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      ticketId?: string | null;
      leaveRequestId?: string | null;
      taskId?: string | null;
      interDeptRequestId?: string | null;
      procurementRequestId?: string | null;
      assetDocumentId?: string | null;
      assetId?: string | null;
      policyDocumentId?: string | null;
      onboardingCandidateId?: string | null;
      staffRequestId?: string | null;
      resignationRequestId?: string | null;
    }>,
    db: NotificationClient = this.prisma,
    options?: { skipEntityCheck?: boolean },
  ) {
    const pending = items.filter((item) => item.userId.trim());
    if (pending.length === 0) return [];

    const kept = options?.skipEntityCheck
      ? pending
      : await this.keepLinkedNotifications(pending, db);
    if (kept.length === 0) return [];

    const rows = await db.notification.createManyAndReturn({
      data: kept.map((item) => ({
        userId: item.userId.trim(),
        type: item.type,
        title: item.title,
        message: item.message,
        ticketId: item.ticketId?.trim() || null,
        leaveRequestId: item.leaveRequestId?.trim() || null,
        taskId: item.taskId?.trim() || null,
        interDeptRequestId: item.interDeptRequestId?.trim() || null,
        procurementRequestId: item.procurementRequestId?.trim() || null,
        assetDocumentId: item.assetDocumentId?.trim() || null,
        assetId: item.assetId?.trim() || null,
        policyDocumentId: item.policyDocumentId?.trim() || null,
        onboardingCandidateId: item.onboardingCandidateId?.trim() || null,
        staffRequestId: item.staffRequestId?.trim() || null,
        resignationRequestId: item.resignationRequestId?.trim() || null,
      })),
    });

    if (db === this.prisma) {
      this.emitLive(rows);
    }

    return rows;
  }

  private async keepLinkedNotifications<
    T extends {
      ticketId?: string | null;
      leaveRequestId?: string | null;
      taskId?: string | null;
      interDeptRequestId?: string | null;
      procurementRequestId?: string | null;
      assetDocumentId?: string | null;
      assetId?: string | null;
      policyDocumentId?: string | null;
      onboardingCandidateId?: string | null;
      staffRequestId?: string | null;
      resignationRequestId?: string | null;
    },
  >(items: T[], db: NotificationClient): Promise<T[]> {
    const ids = (pick: (item: T) => string | null | undefined) => [
      ...new Set(
        items
          .map((item) => pick(item)?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const ticketIds = ids((item) => item.ticketId);
    const leaveIds = ids((item) => item.leaveRequestId);
    const taskIds = ids((item) => item.taskId);
    const interDeptIds = ids((item) => item.interDeptRequestId);
    const procurementIds = ids((item) => item.procurementRequestId);
    const documentIds = ids((item) => item.assetDocumentId);
    const assetIds = ids((item) => item.assetId);
    const policyIds = ids((item) => item.policyDocumentId);
    const onboardingIds = ids((item) => item.onboardingCandidateId);
    const staffRequestIds = ids((item) => item.staffRequestId);
    const resignationIds = ids((item) => item.resignationRequestId);

    const [
      tickets,
      leaves,
      tasks,
      interDept,
      procurement,
      documents,
      assets,
      policies,
      onboarding,
      staffRequests,
      resignations,
    ] = await Promise.all([
      ticketIds.length
        ? db.ticket.findMany({
            where: { id: { in: ticketIds } },
            select: { id: true },
          })
        : [],
      leaveIds.length
        ? db.leaveRequest.findMany({
            where: { id: { in: leaveIds } },
            select: { id: true },
          })
        : [],
      taskIds.length
        ? db.task.findMany({
            where: { id: { in: taskIds } },
            select: { id: true },
          })
        : [],
      interDeptIds.length
        ? db.interDeptRequest.findMany({
            where: { id: { in: interDeptIds } },
            select: { id: true },
          })
        : [],
      procurementIds.length
        ? db.procurementRequest.findMany({
            where: { id: { in: procurementIds } },
            select: { id: true },
          })
        : [],
      documentIds.length
        ? db.assetDocument.findMany({
            where: { id: { in: documentIds } },
            select: { id: true },
          })
        : [],
      assetIds.length
        ? db.asset.findMany({
            where: { id: { in: assetIds } },
            select: { id: true },
          })
        : [],
      policyIds.length
        ? db.policyDocument.findMany({
            where: { id: { in: policyIds } },
            select: { id: true },
          })
        : [],
      onboardingIds.length
        ? db.onboardingCandidate.findMany({
            where: { id: { in: onboardingIds } },
            select: { id: true },
          })
        : [],
      staffRequestIds.length
        ? db.staffRequest.findMany({
            where: { id: { in: staffRequestIds } },
            select: { id: true },
          })
        : [],
      resignationIds.length
        ? db.resignationRequest.findMany({
            where: { id: { in: resignationIds } },
            select: { id: true },
          })
        : [],
    ]);

    const has = (rows: Array<{ id: string }>, id?: string | null) => {
      const value = id?.trim();
      if (!value) return true;
      return rows.some((row) => row.id === value);
    };

    return items.filter(
      (item) =>
        has(tickets, item.ticketId) &&
        has(leaves, item.leaveRequestId) &&
        has(tasks, item.taskId) &&
        has(interDept, item.interDeptRequestId) &&
        has(procurement, item.procurementRequestId) &&
        has(documents, item.assetDocumentId) &&
        has(assets, item.assetId) &&
        has(policies, item.policyDocumentId) &&
        has(onboarding, item.onboardingCandidateId) &&
        has(staffRequests, item.staffRequestId) &&
        has(resignations, item.resignationRequestId),
    );
  }

  async findForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const [items, unreadCount, readCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId },
        select: notificationSelect,
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
      this.prisma.notification.count({
        where: { userId, isRead: true },
      }),
    ]);

    return { items, unreadCount, readCount };
  }

  async markRead(id: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
      select: notificationSelect,
    });
  }

  async markAllRead(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return this.findForUser(userId);
  }

  async markReadByEntity(
    userId: string,
    target: {
      ticketId?: string;
      leaveRequestId?: string;
      taskId?: string;
      interDeptRequestId?: string;
      procurementRequestId?: string;
      assetDocumentId?: string;
      assetId?: string;
      policyDocumentId?: string;
      onboardingCandidateId?: string;
      staffRequestId?: string;
      resignationRequestId?: string;
    },
  ) {
    const entityFilters: Prisma.NotificationWhereInput[] = [];
    if (target.ticketId) entityFilters.push({ ticketId: target.ticketId });
    if (target.leaveRequestId)
      entityFilters.push({ leaveRequestId: target.leaveRequestId });
    if (target.taskId) entityFilters.push({ taskId: target.taskId });
    if (target.interDeptRequestId)
      entityFilters.push({ interDeptRequestId: target.interDeptRequestId });
    if (target.procurementRequestId)
      entityFilters.push({ procurementRequestId: target.procurementRequestId });
    if (target.assetDocumentId)
      entityFilters.push({ assetDocumentId: target.assetDocumentId });
    if (target.assetId) entityFilters.push({ assetId: target.assetId });
    if (target.policyDocumentId)
      entityFilters.push({ policyDocumentId: target.policyDocumentId });
    if (target.onboardingCandidateId)
      entityFilters.push({
        onboardingCandidateId: target.onboardingCandidateId,
      });
    if (target.staffRequestId)
      entityFilters.push({ staffRequestId: target.staffRequestId });
    if (target.resignationRequestId)
      entityFilters.push({ resignationRequestId: target.resignationRequestId });

    if (entityFilters.length > 0) {
      await this.prisma.notification.updateMany({
        where: {
          userId,
          isRead: false,
          OR: entityFilters,
        },
        data: { isRead: true },
      });
    }

    return this.findForUser(userId);
  }

  async clearRead(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    await this.prisma.notification.deleteMany({
      where: { userId, isRead: true },
    });

    return this.findForUser(userId);
  }
}
