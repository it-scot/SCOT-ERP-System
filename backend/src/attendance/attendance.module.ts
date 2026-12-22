import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { BiometricDbService } from './biometric-db.service';

@Module({
  controllers: [AttendanceController],
  providers: [AttendanceService, BiometricDbService],
  exports: [AttendanceService, BiometricDbService],
})
export class AttendanceModule {}
