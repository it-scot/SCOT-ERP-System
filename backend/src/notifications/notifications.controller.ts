import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  InternalAccessGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { FindNotificationsQueryDto } from './dto/find-notifications-query.dto';
import { MarkEntityNotificationsReadDto } from './dto/mark-entity-notifications-read.dto';
import { MarkNotificationDto } from './dto/mark-notification.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(InternalAccessGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @Query() _query: FindNotificationsQueryDto,
    @Req() req: RequestWithActor,
  ) {
    // Always scope to the verified actor; ignore client-supplied userId so
    // callers cannot read another user's notifications or hit 403 on switches.
    return this.notificationsService.findForUser(req.actor!.id);
  }

  @Patch('read-all')
  markAllRead(
    @Body() _dto: MarkNotificationDto,
    @Req() req: RequestWithActor,
  ) {
    return this.notificationsService.markAllRead(req.actor!.id);
  }

  @Patch('clear-read')
  clearRead(
    @Body() _dto: MarkNotificationDto,
    @Req() req: RequestWithActor,
  ) {
    return this.notificationsService.clearRead(req.actor!.id);
  }

  @Patch('read-by-entity')
  markReadByEntity(
    @Body() dto: MarkEntityNotificationsReadDto,
    @Req() req: RequestWithActor,
  ) {
    return this.notificationsService.markReadByEntity(req.actor!.id, dto);
  }

  @Patch(':id/read')
  markRead(
    @Param('id') id: string,
    @Body() _dto: MarkNotificationDto,
    @Req() req: RequestWithActor,
  ) {
    return this.notificationsService.markRead(id, req.actor!.id);
  }
}
