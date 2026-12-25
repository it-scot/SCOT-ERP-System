import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { LetterController } from './letter.controller';
import { LetterService } from './letter.service';

@Module({
  imports: [SettingsModule, NotificationsModule],
  controllers: [LetterController],
  providers: [LetterService],
})
export class LetterModule {}
