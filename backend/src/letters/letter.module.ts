import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { LetterController } from './letter.controller';
import { LetterService } from './letter.service';

@Module({
  imports: [SettingsModule],
  controllers: [LetterController],
  providers: [LetterService],
})
export class LetterModule {}
