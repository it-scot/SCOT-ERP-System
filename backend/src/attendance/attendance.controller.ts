import { Controller, Get, Query } from '@nestjs/common';
import { FindAttendanceQueryDto } from './dto/find-attendance-query.dto';
import { AttendanceService } from './attendance.service';

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get()
  getMonth(@Query() query: FindAttendanceQueryDto) {
    return this.attendanceService.getMonth(query.userId, query.year, query.month);
  }
}
