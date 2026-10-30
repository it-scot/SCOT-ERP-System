import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { FindNotificationsQueryDto } from './dto/find-notifications-query.dto';
import { MarkNotificationDto } from './dto/mark-notification.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(@Query() query: FindNotificationsQueryDto) {
    return this.notificationsService.findForUser(query.userId);
  }

  @Patch('read-all')
  markAllRead(@Body() dto: MarkNotificationDto) {
    return this.notificationsService.markAllRead(dto.userId);
  }

  @Patch('clear-read')
  clearRead(@Body() dto: MarkNotificationDto) {
    return this.notificationsService.clearRead(dto.userId);
  }

  @Patch(':id/read')
  markRead(@Param('id') id: string, @Body() dto: MarkNotificationDto) {
    return this.notificationsService.markRead(id, dto.userId);
  }
}
