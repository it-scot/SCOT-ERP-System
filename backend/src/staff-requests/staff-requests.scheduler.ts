import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { StaffRequestsService } from './staff-requests.service';

/** Confirms expired withdrawals and marks resigned staff after handover. */
@Injectable()
export class StaffRequestsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StaffRequestsScheduler.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly staffRequests: StaffRequestsService) {}

  onModuleInit() {
    // Poll every 10 minutes instead of every minute to avoid idle DB queries
    this.timer = setInterval(() => {
      void this.tick();
    }, 10 * 60_000);
    this.timer.unref?.();
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.staffRequests.syncDueResignations();
    } catch (error) {
      this.logger.error('Resignation scheduler failed', error as Error);
    } finally {
      this.running = false;
    }
  }
}
