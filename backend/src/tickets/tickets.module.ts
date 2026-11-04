import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { TicketQueueService } from './ticket-queue';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [SettingsModule, NotificationsModule],
  controllers: [TicketsController],
  providers: [TicketsService, TicketQueueService],
  exports: [TicketsService],
})
export class TicketsModule {}
