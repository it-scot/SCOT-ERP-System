import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { CreateWorkLogDto } from './dto/create-work-log.dto';
import { DeleteWorkLogQueryDto } from './dto/delete-work-log-query.dto';
import { FindWorkLogsQueryDto } from './dto/find-work-logs-query.dto';
import { UpdateWorkLogDto } from './dto/update-work-log.dto';
import { WorkLogsService } from './work-logs.service';

@Controller('work-logs')
@UseGuards(InternalWriteGuard)
export class WorkLogsController {
  constructor(private readonly workLogs: WorkLogsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateWorkLogDto) {
    return this.workLogs.create(dto);
  }

  @Get()
  findMine(@Query() query: FindWorkLogsQueryDto) {
    return this.workLogs.findMine(query);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateWorkLogDto) {
    return this.workLogs.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteWorkLogQueryDto) {
    return this.workLogs.remove(id, query.actorUserId, query.actorRole);
  }
}
