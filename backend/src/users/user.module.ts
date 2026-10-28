import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [SettingsModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
