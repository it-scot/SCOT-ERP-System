import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindMyTasksQueryDto } from './dto/find-my-tasks-query.dto';
import { FindTaskQueryDto } from './dto/find-task-query.dto';
import { FindTaskSummaryQueryDto } from './dto/find-task-summary-query.dto';
import { FindTeamTasksQueryDto } from './dto/find-team-tasks-query.dto';
import { ReviewTaskDto } from './dto/review-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TasksService } from './tasks.service';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTaskDto) {
    return this.tasks.create(dto);
  }

  @Get('my')
  findMine(@Query() query: FindMyTasksQueryDto) {
    return this.tasks.findMine(query);
  }

  @Get('team')
  findTeam(@Query() query: FindTeamTasksQueryDto) {
    return this.tasks.findTeam(query);
  }

  @Get('summary')
  summary(@Query() query: FindTaskSummaryQueryDto) {
    return this.tasks.departmentSummary(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: FindTaskQueryDto) {
    return this.tasks.findOne(id, query.actorUserId);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTaskStatusDto) {
    return this.tasks.updateStatus(id, dto);
  }

  @Patch(':id/review')
  review(@Param('id') id: string, @Body() dto: ReviewTaskDto) {
    return this.tasks.review(id, dto);
  }
}
