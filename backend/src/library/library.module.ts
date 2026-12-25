import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { LibraryDbService } from './library-db.service';
import { LibraryReminderScheduler } from './library-reminder.scheduler';
import { LibraryController } from './library.controller';
import { LibraryService } from './library.service';

@Module({
  imports: [NotificationsModule, SettingsModule],
  controllers: [LibraryController],
  providers: [LibraryDbService, LibraryService, LibraryReminderScheduler],
  exports: [LibraryService],
})
export class LibraryModule {}
