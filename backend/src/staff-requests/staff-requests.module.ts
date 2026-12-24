import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { StaffRequestsController } from './staff-requests.controller';
import { StaffRequestsScheduler } from './staff-requests.scheduler';
import { StaffRequestsService } from './staff-requests.service';

@Module({
  imports: [NotificationsModule, SettingsModule],
  controllers: [StaffRequestsController],
  providers: [StaffRequestsService, StaffRequestsScheduler],
})
export class StaffRequestsModule {}
