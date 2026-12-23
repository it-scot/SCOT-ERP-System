import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AnnualLeaveSubmissionController } from './annual-leave-submission.controller';
import { AnnualLeaveSubmissionService } from './annual-leave-submission.service';
import { LeaveController } from './leave.controller';
import { LeaveRequestsController } from './leave-requests.controller';
import { LeaveRequestsService } from './leave-requests.service';
import { LeaveService } from './leave.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    LeaveController,
    AnnualLeaveSubmissionController,
    LeaveRequestsController,
  ],
  providers: [
    LeaveService,
    LeaveRequestsService,
    AnnualLeaveSubmissionService,
  ],
  exports: [
    LeaveService,
    LeaveRequestsService,
    AnnualLeaveSubmissionService,
  ],
})
export class LeaveModule {}
