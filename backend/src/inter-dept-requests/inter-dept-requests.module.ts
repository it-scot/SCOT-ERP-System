import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { InterDeptRequestsController } from './inter-dept-requests.controller';
import { InterDeptRequestsService } from './inter-dept-requests.service';

@Module({
  imports: [SettingsModule, NotificationsModule],
  controllers: [InterDeptRequestsController],
  providers: [InterDeptRequestsService],
  exports: [InterDeptRequestsService],
})
export class InterDeptRequestsModule {}
