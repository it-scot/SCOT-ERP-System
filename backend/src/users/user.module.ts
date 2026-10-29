import { Module } from '@nestjs/common';
import { LeaveModule } from '../leave/leave.module';
import { SettingsModule } from '../settings/settings.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [SettingsModule, LeaveModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
