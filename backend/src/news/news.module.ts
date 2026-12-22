import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';

@Module({
  imports: [SettingsModule],
  controllers: [NewsController],
  providers: [NewsService],
})
export class NewsModule {}
