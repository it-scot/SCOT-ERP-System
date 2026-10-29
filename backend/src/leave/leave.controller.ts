import { Controller, Get, Query } from '@nestjs/common';
import { FindLeaveOverviewQueryDto } from './dto/find-leave-overview-query.dto';
import { FindLeaveQueryDto } from './dto/find-leave-query.dto';
import { LeaveService } from './leave.service';

@Controller('leave')
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  @Get('balances')
  getBalances(@Query() query: FindLeaveQueryDto) {
    return this.leaveService.getBalances(query.userId, query.year);
  }

  @Get('overview')
  getOverview(@Query() query: FindLeaveOverviewQueryDto) {
    return this.leaveService.getOverview(query.year);
  }
}
