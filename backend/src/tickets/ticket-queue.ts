import { BadRequestException, Injectable } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { currentQueueDate, QUEUE_STATUSES } from './ticket-queue.util';

export {
  currentQueueDate,
  isQueuedStatus,
  QUEUE_STATUSES,
} from './ticket-queue.util';

type DbClient = Prisma.TransactionClient | PrismaService;

type QueueRow = {
  id: string;
  createdById: string;
  queueNumber: number | null;
  queueDate: Date | null;
  createdAt: Date;
};

type QueueNotificationRow = Awaited<
  ReturnType<NotificationsService['createMany']>
>[number];

@Injectable()
export class TicketQueueService {
  private queueCheckedAt = 0;
  private queueCheckedDate = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async ensureFresh() {
    const date = currentQueueDate();
    const now = Date.now();
    if (
      now - this.queueCheckedAt < 5_000 &&
      this.queueCheckedDate === date.getTime()
    ) {
      return;
    }

    const stale = await this.prisma.ticket.findFirst({
      where: this.staleQueueWhere(date),
      select: { id: true },
    });
    if (!stale) {
      this.queueCheckedAt = now;
      this.queueCheckedDate = date.getTime();
      return;
    }

    const created = await this.prisma.$transaction((tx) =>
      this.resetIfNeeded(tx),
    );
    this.notifications.emitLive(created);
    this.queueCheckedAt = Date.now();
    this.queueCheckedDate = date.getTime();
  }

  async resetIfNeeded(tx: DbClient): Promise<QueueNotificationRow[]> {
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(781234)`;
    }
    const date = currentQueueDate();
    const stale = await tx.ticket.findFirst({
      where: this.staleQueueWhere(date),
      select: { id: true },
    });
    if (!stale) return [];

    const active = await tx.ticket.findMany({
      where: { status: { in: QUEUE_STATUSES } },
      select: {
        id: true,
        createdById: true,
        queueNumber: true,
        queueDate: true,
        createdAt: true,
      },
    });

    const ordered = [...active].sort((a, b) => {
      const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
      const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
    return this.writeOrder(tx, ordered, date);
  }

  async enqueueNew(
    tx: DbClient,
    ticketId: string,
  ): Promise<{ queueNumber: number; notifications: QueueNotificationRow[] }> {
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(781234)`;
    }
    const resetNotices = await this.resetIfNeeded(tx);
    const date = currentQueueDate();
    const max = await tx.ticket.aggregate({
      where: {
        status: { in: QUEUE_STATUSES },
        queueDate: date,
        queueNumber: { not: null },
      },
      _max: { queueNumber: true },
    });
    const next = (max._max.queueNumber ?? 0) + 1;
    const previous = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, createdById: true, queueNumber: true },
    });
    if (!previous) {
      throw new BadRequestException('Ticket not found');
    }
    await tx.ticket.update({
      where: { id: ticketId },
      data: { queueNumber: next, queueDate: date },
    });
    const notices = await this.notifyChanges(
      tx,
      [
        {
          id: previous.id,
          createdById: previous.createdById,
          from: previous.queueNumber,
          to: next,
        },
      ],
      previous.queueNumber === 1 ? previous.id : null,
      next === 1 ? ticketId : null,
      next === 1 ? previous.createdById : null,
      next === 1 ? next : null,
    );
    return { queueNumber: next, notifications: [...resetNotices, ...notices] };
  }

  async leaveQueue(
    tx: DbClient,
    ticketId: string,
  ): Promise<QueueNotificationRow[]> {
    // Acquire queue advisory lock BEFORE row-locking the ticket to match enqueueNew/moveTo lock order
    // and avoid AB-BA deadlocks under concurrent ticket resolution & creation.
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(781234)`;
    }
    await tx.ticket.update({
      where: { id: ticketId },
      data: { queueNumber: null, queueDate: null },
    });
    return this.compact(tx);
  }

  async compact(tx: DbClient): Promise<QueueNotificationRow[]> {
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(781234)`;
    }
    const date = currentQueueDate();
    const active = await tx.ticket.findMany({
      where: { status: { in: QUEUE_STATUSES } },
      select: {
        id: true,
        createdById: true,
        queueNumber: true,
        queueDate: true,
        createdAt: true,
      },
    });
    const ordered = [...active].sort((a, b) => {
      const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
      const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
    return this.writeOrder(tx, ordered, date);
  }

  async moveTo(
    tx: DbClient,
    ticketId: string,
    queueNumber: number,
  ): Promise<{ queueNumber: number; notifications: QueueNotificationRow[] }> {
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(781234)`;
    }
    const resetNotices = await this.resetIfNeeded(tx);
    const date = currentQueueDate();
    const active = await tx.ticket.findMany({
      where: { status: { in: QUEUE_STATUSES } },
      select: {
        id: true,
        createdById: true,
        queueNumber: true,
        queueDate: true,
        createdAt: true,
      },
    });
    const ordered = [...active].sort((a, b) => {
      const aNum = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
      const bNum = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
    const fromIndex = ordered.findIndex((row) => row.id === ticketId);
    if (fromIndex < 0) {
      throw new BadRequestException(
        'Only queued tickets can change queue number',
      );
    }
    const toIndex = Math.max(0, Math.min(queueNumber - 1, ordered.length - 1));
    const [item] = ordered.splice(fromIndex, 1);
    if (!item) {
      throw new BadRequestException(
        'Only queued tickets can change queue number',
      );
    }
    ordered.splice(toIndex, 0, item);
    const notices = await this.writeOrder(tx, ordered, date);
    return {
      queueNumber: toIndex + 1,
      notifications: [...resetNotices, ...notices],
    };
  }

  private async writeOrder(
    tx: DbClient,
    rows: QueueRow[],
    date: Date,
  ): Promise<QueueNotificationRow[]> {
    const previousFirst = rows.find((row) => row.queueNumber === 1)?.id ?? null;
    const changes: Array<{
      id: string;
      createdById: string;
      from: number | null;
      to: number;
    }> = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      if (!row) continue;
      const next = index + 1;
      const dateChanged =
        !row.queueDate || row.queueDate.getTime() !== date.getTime();
      if (row.queueNumber !== next || dateChanged) {
        changes.push({
          id: row.id,
          createdById: row.createdById,
          from: row.queueNumber,
          to: next,
        });
      }
    }

    if (changes.length > 0) {
      if (typeof tx.$executeRaw === 'function') {
        const ids = changes.map((c) => c.id);
        const nums = changes.map((c) => c.to);
        await tx.$executeRaw`
          UPDATE "tickets" AS t
          SET "queueNumber" = v.q,
              "queueDate" = ${date}::date
          FROM unnest(${ids}::text[], ${nums}::int[]) AS v(id, q)
          WHERE t.id = v.id
        `;
      } else {
        for (const c of changes) {
          await tx.ticket.update({
            where: { id: c.id },
            data: { queueNumber: c.to, queueDate: date },
          });
        }
      }
    }

    const nextFirst = rows[0] ?? null;
    return this.notifyChanges(
      tx,
      changes,
      previousFirst,
      nextFirst?.id ?? null,
      nextFirst?.createdById ?? null,
      nextFirst ? 1 : null,
    );
  }

  private async notifyChanges(
    tx: DbClient,
    changes: Array<{
      id: string;
      createdById: string;
      from: number | null;
      to: number;
    }>,
    previousFirstId: string | null,
    nextFirstId: string | null,
    nextFirstUserId: string | null,
    nextFirstNumber: number | null,
  ): Promise<QueueNotificationRow[]> {
    const pending: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      ticketId: string;
    }> = [];
    const becameFirst = Boolean(nextFirstId && nextFirstId !== previousFirstId);
    for (const change of changes) {
      if (change.from === change.to) continue;
      if (becameFirst && change.id === nextFirstId) {
        pending.push({
          userId: change.createdById,
          type: NotificationType.QUEUE_NEXT,
          title: 'You are next! Be ready! ⚡',
          message: `Your IT ticket is now #${change.to} in the queue.`,
          ticketId: change.id,
        });
        continue;
      }
      pending.push({
        userId: change.createdById,
        type: NotificationType.QUEUE_UPDATED,
        title: `Queue number updated to #${change.to} 🔢`,
        message: `Your IT ticket is now #${change.to} in the queue.`,
        ticketId: change.id,
      });
    }

    if (
      becameFirst &&
      nextFirstId &&
      nextFirstUserId &&
      !changes.some((change) => change.id === nextFirstId)
    ) {
      pending.push({
        userId: nextFirstUserId,
        type: NotificationType.QUEUE_NEXT,
        title: 'You are next! Be ready! ⚡',
        message: `Your IT ticket is now #${nextFirstNumber ?? 1} in the queue.`,
        ticketId: nextFirstId,
      });
    }

    if (pending.length === 0) return [];
    return this.notifications.createMany(pending, tx);
  }

  private staleQueueWhere(date: Date): Prisma.TicketWhereInput {
    return {
      status: { in: QUEUE_STATUSES },
      NOT: { queueNumber: null, queueDate: null },
      OR: [
        { queueDate: null },
        { queueDate: { lt: date } },
        { queueNumber: null },
      ],
    };
  }
}
