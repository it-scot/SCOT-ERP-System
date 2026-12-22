import { Controller, Get, Query } from '@nestjs/common';
import { FindAttendanceQueryDto } from './dto/find-attendance-query.dto';
import { FindAttendanceRegisterQueryDto } from './dto/find-attendance-register-query.dto';
import { FindTodayAttendanceQueryDto } from './dto/find-today-attendance-query.dto';
import { AttendanceService } from './attendance.service';

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('register')
  getRegister(@Query() query: FindAttendanceRegisterQueryDto) {
    return this.attendanceService.getRegister(query);
  }

  @Get('today')
  getToday(@Query() query: FindTodayAttendanceQueryDto) {
    return this.attendanceService.getToday(query.userId);
  }

  @Get('campus-today')
  getCampusToday() {
    return this.attendanceService.getCampusToday();
  }

  @Get()
  getMonth(@Query() query: FindAttendanceQueryDto) {
    return this.attendanceService.getMonth(query.userId, query.year, query.month);
  }
}
