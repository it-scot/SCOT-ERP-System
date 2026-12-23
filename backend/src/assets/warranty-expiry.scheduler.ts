import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EmploymentStatus, NotificationType, Role } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Daily Asia/Colombo check: notify DI 30 days before manufacturer warranty expiry.
 * Uses a simple interval so the check runs once per Asia/Colombo day.
 */
@Injectable()
export class WarrantyExpiryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WarrantyExpiryScheduler.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private lastRunDay: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 60_000);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private colomboDay() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  private async tick() {
    if (this.running) return;
    const today = this.colomboDay();
    // Run once per Colombo calendar day (first poll after midnight + boot).
    if (this.lastRunDay === today) return;

    this.running = true;
    try {
      await this.notifyExpiringWarranties(today);
      this.lastRunDay = today;
    } catch (error) {
      this.logger.error('Warranty expiry notification failed', error as Error);
    } finally {
      this.running = false;
    }
  }

  private async notifyExpiringWarranties(todayIso: string) {
    const target = new Date(`${todayIso}T00:00:00.000Z`);
    target.setUTCDate(target.getUTCDate() + 30);
    const targetIso = target.toISOString().slice(0, 10);

    const assets = await this.prisma.asset.findMany({
      where: {
        hasManufacturerWarranty: true,
        warrantyEndDate: {
          gte: new Date(`${todayIso}T00:00:00.000Z`),
          lte: new Date(`${targetIso}T00:00:00.000Z`),
        },
        warrantyExpiryNotifiedAt: null,
        status: { not: 'RETIRED' },
      },
      select: {
        id: true,
        assetCode: true,
        name: true,
        warrantyEndDate: true,
        warrantyVendor: true,
      },
      take: 200,
    });

    if (assets.length === 0) return;

    const diUsers = await this.prisma.user.findMany({
      where: {
        role: Role.DI,
        status: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISMISSED,
          ],
        },
      },
      select: { id: true },
    });
    if (diUsers.length === 0) return;

    const notices = assets.flatMap((asset) => {
      const end = asset.warrantyEndDate
        ? asset.warrantyEndDate.toISOString().slice(0, 10)
        : todayIso;
      const daysLeft = Math.max(
        0,
        Math.round(
          (new Date(`${end}T00:00:00.000Z`).getTime() -
            new Date(`${todayIso}T00:00:00.000Z`).getTime()) /
            86_400_000,
        ),
      );
      const message = `${asset.assetCode} (${asset.name}) warranty ends in ${daysLeft} day${
        daysLeft === 1 ? '' : 's'
      }${asset.warrantyVendor ? ` · ${asset.warrantyVendor}` : ''}.`;
      return diUsers.map((di) => ({
        userId: di.id,
        type: NotificationType.ASSET_WARRANTY_EXPIRING,
        title: 'Manufacturer warranty expiring soon',
        message,
        assetId: asset.id,
      }));
    });

    await this.notifications.createMany(notices);
    await this.prisma.asset.updateMany({
      where: { id: { in: assets.map((asset) => asset.id) } },
      data: { warrantyExpiryNotifiedAt: new Date() },
    });

    this.logger.log(
      `Notified DI about ${assets.length} warranty expiry(s) within 30 days`,
    );
  }
}
