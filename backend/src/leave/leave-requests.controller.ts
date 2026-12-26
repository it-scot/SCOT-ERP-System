import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { AddCompOffDto } from './dto/add-comp-off.dto';
import { ApproveLeaveDto } from './dto/approve-leave.dto';
import { CancelLeaveRequestDto } from './dto/cancel-leave-request.dto';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { FindLeaveRequestQueryDto } from './dto/find-leave-request-query.dto';
import { FindMyLeavesQueryDto } from './dto/find-my-leaves-query.dto';
import { FindPendingHodQueryDto } from './dto/find-pending-hod-query.dto';
import { FindPendingHrQueryDto } from './dto/find-pending-hr-query.dto';
import { RejectLeaveDto } from './dto/reject-leave.dto';
import { LeaveRequestsService } from './leave-requests.service';

@Controller('leaves')
@UseGuards(InternalWriteGuard)
export class LeaveRequestsController {
  constructor(private readonly leaveRequests: LeaveRequestsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateLeaveRequestDto) {
    return this.leaveRequests.create(dto);
  }

  @Post('comp-off')
  addCompOff(@Body() dto: AddCompOffDto) {
    return this.leaveRequests.addCompOff(dto);
  }

  @Get('my')
  findMine(@Query() query: FindMyLeavesQueryDto) {
    return this.leaveRequests.findMine(query.userId, query.year);
  }

  @Get('balances')
  getBalances(@Query() query: FindMyLeavesQueryDto) {
    return this.leaveRequests.getMyBalances(query.userId, query.year);
  }

  @Get('pending/hod')
  pendingHod(@Query() query: FindPendingHodQueryDto) {
    return this.leaveRequests.findPendingForHod(query.hodUserId);
  }

  @Get('pending/hr')
  pendingHr(@Query() query: FindPendingHrQueryDto) {
    return this.leaveRequests.findPendingForHr(query.actorUserId, {
      departmentId: query.departmentId,
      type: query.type,
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: FindLeaveRequestQueryDto) {
    return this.leaveRequests.findOne(id, query.userId);
  }

  @Patch(':id/cancel')
  cancel(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: CancelLeaveRequestDto,
  ) {
    if (
      req.actor &&
      dto.userId !== req.actor.id &&
      req.actor.role !== Role.HR
    ) {
      throw new ForbiddenException(
        'You can only cancel your own leave requests',
      );
    }
    return this.leaveRequests.cancel(id, dto.userId);
  }

  @Patch(':id/hod-approve')
  hodApprove(@Param('id') id: string, @Body() dto: ApproveLeaveDto) {
    return this.leaveRequests.approveByHod(id, dto.actorUserId);
  }

  @Patch(':id/hod-reject')
  hodReject(@Param('id') id: string, @Body() dto: RejectLeaveDto) {
    return this.leaveRequests.rejectByHod(id, dto.actorUserId, dto.reason);
  }

  @Patch(':id/hr-approve')
  hrApprove(@Param('id') id: string, @Body() dto: ApproveLeaveDto) {
    return this.leaveRequests.approveByHr(id, dto.actorUserId);
  }

  @Patch(':id/hr-reject')
  hrReject(@Param('id') id: string, @Body() dto: RejectLeaveDto) {
    return this.leaveRequests.rejectByHr(id, dto.actorUserId, dto.reason);
  }
}
