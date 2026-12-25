import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { LibraryService } from './library.service';

const CHECK_INTERVAL_MS = 5 * 60_000;
const INITIAL_DELAY_MS = 30_000;

/**
 * Checks `scot-library` every 5 minutes for issued books due tomorrow
 * (Asia/Colombo calendar) that have not yet received a reminder notification.
 */
@Injectable()
export class LibraryReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LibraryReminderScheduler.name);
  private initialTimer: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly library: LibraryService) {}

  onModuleInit() {
    this.initialTimer = setTimeout(() => {
      void this.tick();
    }, INITIAL_DELAY_MS);
    this.initialTimer.unref?.();

    this.timer = setInterval(() => {
      void this.tick();
    }, CHECK_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const [dueTomorrow, overdue] = await Promise.all([
        this.library.sendDueTomorrowReminders(),
        this.library.sendOverdueReminders(),
      ]);
      if (dueTomorrow > 0) {
        this.logger.log(
          `Sent ${dueTomorrow} day-before library book return reminder(s)`,
        );
      }
      if (overdue > 0) {
        this.logger.log(`Sent ${overdue} overdue library book alert(s)`);
      }
    } catch (err) {
      this.logger.warn(
        `Library reminder sweep failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
