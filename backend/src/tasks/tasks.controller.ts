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
  UseGuards,
} from '@nestjs/common';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { AddTaskAttachmentsDto } from './dto/add-task-attachments.dto';
import { CancelTaskDto } from './dto/cancel-task.dto';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindMyTasksQueryDto } from './dto/find-my-tasks-query.dto';
import { FindTaskQueryDto } from './dto/find-task-query.dto';
import { FindTaskSummaryQueryDto } from './dto/find-task-summary-query.dto';
import { FindTeamTasksQueryDto } from './dto/find-team-tasks-query.dto';
import { ReassignTaskDto } from './dto/reassign-task.dto';
import { ReviewTaskDto } from './dto/review-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TasksService } from './tasks.service';

@Controller('tasks')
@UseGuards(InternalWriteGuard)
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

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(id, dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTaskStatusDto) {
    return this.tasks.updateStatus(id, dto);
  }

  @Patch(':id/review')
  review(@Param('id') id: string, @Body() dto: ReviewTaskDto) {
    return this.tasks.review(id, dto);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelTaskDto) {
    return this.tasks.cancel(id, dto);
  }

  @Patch(':id/reassign')
  reassign(@Param('id') id: string, @Body() dto: ReassignTaskDto) {
    return this.tasks.reassign(id, dto);
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  addComment(@Param('id') id: string, @Body() dto: CreateTaskCommentDto) {
    return this.tasks.addComment(id, dto);
  }

  @Post(':id/attachments')
  @HttpCode(HttpStatus.CREATED)
  addAttachments(@Param('id') id: string, @Body() dto: AddTaskAttachmentsDto) {
    return this.tasks.addAttachments(id, dto);
  }
}
