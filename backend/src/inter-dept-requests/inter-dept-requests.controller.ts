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
import { AssignInterDeptRequestDto } from './dto/assign-inter-dept-request.dto';
import { CancelInterDeptRequestDto } from './dto/cancel-inter-dept-request.dto';
import { CreateInterDeptRequestDto } from './dto/create-inter-dept-request.dto';
import { DeliverInterDeptRequestDto } from './dto/deliver-inter-dept-request.dto';
import {
  FindInterDeptActorQueryDto,
  FindInterDeptHodQueryDto,
  FindMyInterDeptAssignmentsQueryDto,
} from './dto/find-inter-dept-query.dto';
import { UpdateAssignmentStatusDto } from './dto/update-assignment-status.dto';
import { InterDeptRequestsService } from './inter-dept-requests.service';

@Controller('inter-dept-requests')
@UseGuards(InternalWriteGuard)
export class InterDeptRequestsController {
  constructor(private readonly requests: InterDeptRequestsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateInterDeptRequestDto) {
    return this.requests.create(dto);
  }

  @Get('hods')
  listHods(@Query() query: FindInterDeptActorQueryDto) {
    return this.requests.listTargetHods(query.actorUserId);
  }

  @Get('outgoing')
  findOutgoing(@Query() query: FindInterDeptHodQueryDto) {
    return this.requests.findOutgoing(query.hodUserId, query.status);
  }

  @Get('incoming')
  findIncoming(@Query() query: FindInterDeptHodQueryDto) {
    return this.requests.findIncoming(query.hodUserId, query.status);
  }

  @Get('my-assignments')
  findMyAssignments(@Query() query: FindMyInterDeptAssignmentsQueryDto) {
    return this.requests.findMyAssignments(query.userId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: FindInterDeptActorQueryDto) {
    return this.requests.findOne(id, query.actorUserId);
  }

  @Patch(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignInterDeptRequestDto) {
    return this.requests.assign(id, dto);
  }

  @Patch(':id/assignments/:assignmentId/status')
  updateAssignmentStatus(
    @Param('id') id: string,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateAssignmentStatusDto,
  ) {
    return this.requests.updateAssignmentStatus(id, assignmentId, dto);
  }

  @Patch(':id/deliver')
  deliver(@Param('id') id: string, @Body() dto: DeliverInterDeptRequestDto) {
    return this.requests.deliver(id, dto);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelInterDeptRequestDto) {
    return this.requests.cancel(id, dto);
  }
}
