import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { LeaveController } from './leave.controller';
import { LeaveRequestsController } from './leave-requests.controller';
import { LeaveRequestsService } from './leave-requests.service';
import { LeaveService } from './leave.service';

@Module({
  imports: [NotificationsModule],
  controllers: [LeaveController, LeaveRequestsController],
  providers: [LeaveService, LeaveRequestsService],
  exports: [LeaveService, LeaveRequestsService],
})
export class LeaveModule {}
