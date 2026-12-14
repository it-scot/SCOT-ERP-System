import { Module } from '@nestjs/common';
import { LeaveModule } from '../leave/leave.module';
import { SettingsModule } from '../settings/settings.module';
import { ShiftsModule } from '../shifts/shifts.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [SettingsModule, LeaveModule, ShiftsModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
