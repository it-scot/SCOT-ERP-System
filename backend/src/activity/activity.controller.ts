import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { ActivityService } from './activity.service';
import { ActivityYearQueryDto, RecordVisitDto } from './dto/activity-query.dto';

@Controller('activity')
@UseGuards(InternalWriteGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get('year')
  year(@Query() query: ActivityYearQueryDto) {
    return this.activity.yearGraph(query.userId, query.year);
  }

  @Get('recap')
  recap(@Query() query: ActivityYearQueryDto) {
    return this.activity.recap(query.userId, query.year);
  }

  @Post('visit')
  @HttpCode(HttpStatus.OK)
  visit(@Req() req: RequestWithActor, @Body() dto: RecordVisitDto) {
    return this.activity.recordVisit(req.actor?.id ?? dto.actorUserId);
  }
}
