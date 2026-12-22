import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceNotesService } from './attendance-notes.service';
import { AttendanceService } from './attendance.service';
import { BiometricDbService } from './biometric-db.service';

@Module({
  imports: [NotificationsModule],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceNotesService, BiometricDbService],
  exports: [AttendanceService, BiometricDbService],
})
export class AttendanceModule {}
