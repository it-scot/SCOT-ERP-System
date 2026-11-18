import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EmploymentStatus, NotificationType, Role } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from './bookings.service';
import { colomboParts, formatDateOnly } from './classroom-rules';

/**
 * Polls Asia/Colombo clock and fires the Friday 14:30 weekend classroom summary once.
 * Avoids adding @nestjs/schedule as a hard dependency.
 */
@Injectable()
export class ClassroomWeekendScheduler
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ClassroomWeekendScheduler.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 30_000);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    const { weekday, hour, minute } = colomboParts();
    // Fire in the 14:30–14:31 window (poll every 30s).
    if (weekday !== 'Fri' || hour !== 14 || minute !== 30) return;

    this.running = true;
    try {
      await this.sendWeekendSummary();
    } catch (error) {
      this.logger.error('Weekend classroom summary failed', error as Error);
    } finally {
      this.running = false;
    }
  }

  /** Public for manual/testing triggers. */
  async sendWeekendSummary(now = new Date()) {
    const { saturday, sunday } = this.bookings.weekendDates(now);
    const existing = await this.prisma.classroomWeekendSummaryLog.findUnique({
      where: { saturdayDate: saturday },
    });
    if (existing) return { skipped: true as const, reason: 'already-sent' };

    const bookings = await this.prisma.classroomBooking.findMany({
      where: {
        status: 'CONFIRMED',
        date: { in: [saturday, sunday] },
      },
      include: {
        rooms: { include: { room: true } },
        booker: { select: { fullName: true } },
        department: { select: { name: true } },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    const satKey = formatDateOnly(saturday);
    const sunKey = formatDateOnly(sunday);
    const lines = bookings.map((b) => {
      const rooms = b.rooms
        .map((r) => `${r.room.building} · ${r.room.name}`)
        .join(', ');
      return `${formatDateOnly(b.date)} ${b.startTime}–${b.endTime} · ${rooms} · ${b.department.name} · ${b.booker.fullName}`;
    });

    const title = 'Weekend classroom bookings';
    const message =
      bookings.length === 0
        ? `No confirmed classroom bookings for ${satKey}–${sunKey}.`
        : `${bookings.length} booking(s) for ${satKey} & ${sunKey}: ${lines.slice(0, 8).join(' | ')}${lines.length > 8 ? ` | +${lines.length - 8} more` : ''}`;

    const recipients = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.DI, Role.ADMIN_LOGISTICS] },
        status: {
          notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
        },
      },
      select: { id: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.classroomWeekendSummaryLog.create({
        data: {
          saturdayDate: saturday,
          sundayDate: sunday,
          bookingCount: bookings.length,
        },
      });
    });

    await Promise.all(
      recipients.map((user) =>
        this.notifications.create({
          userId: user.id,
          type: NotificationType.CLASSROOM_WEEKEND_SUMMARY,
          title,
          message,
        }),
      ),
    );

    this.logger.log(
      `Weekend classroom summary sent (${bookings.length} bookings) to ${recipients.length} recipients.`,
    );
    return { skipped: false as const, bookingCount: bookings.length };
  }
}
