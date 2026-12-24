import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { AttendanceNotesService } from './attendance-notes.service';
import { AttendanceService } from './attendance.service';
import {
  RaiseAttendanceConcernDto,
  SubmitAttendanceNoteDto,
} from './dto/attendance-concern.dto';
import { FindAttendanceQueryDto } from './dto/find-attendance-query.dto';
import { FindCoworkerAttendanceQueryDto } from './dto/find-coworker-attendance-query.dto';
import { FindAttendanceRegisterQueryDto } from './dto/find-attendance-register-query.dto';
import { FindTodayAttendanceQueryDto } from './dto/find-today-attendance-query.dto';
import {
  CreateOffDayWorkDto,
  DecideOffDayWorkDto,
  FindOffDayWorkQueryDto,
} from './dto/off-day-work.dto';

@Controller('attendance')
@UseGuards(InternalWriteGuard)
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly notes: AttendanceNotesService,
  ) {}

  @Get('register')
  getRegister(@Query() query: FindAttendanceRegisterQueryDto) {
    return this.attendanceService.getRegister(query);
  }

  @Get('coworkers')
  getCoworkers(@Query() query: FindCoworkerAttendanceQueryDto) {
    return this.attendanceService.getCoworkerRegister(query);
  }

  @Get('today')
  getToday(@Query() query: FindTodayAttendanceQueryDto) {
    return this.attendanceService.getToday(query.userId);
  }

  @Get('campus-today')
  getCampusToday() {
    return this.attendanceService.getCampusToday();
  }

  @Get('off-day-work')
  listOffDayWork(@Query() query: FindOffDayWorkQueryDto) {
    return this.notes.listOffDayWork(
      query.actorUserId,
      query.actorRole,
      query.userId,
    );
  }

  @Post('off-day-work')
  createOffDayWork(@Body() dto: CreateOffDayWorkDto) {
    return this.notes.createOffDayWork(dto);
  }

  @Patch('off-day-work/:id/approve')
  approveOffDayWork(@Param('id') id: string, @Body() dto: DecideOffDayWorkDto) {
    return this.notes.decideOffDayWork(id, dto, 'APPROVED');
  }

  @Patch('off-day-work/:id/reject')
  rejectOffDayWork(@Param('id') id: string, @Body() dto: DecideOffDayWorkDto) {
    return this.notes.decideOffDayWork(id, dto, 'REJECTED');
  }

  @Post('concerns')
  raiseConcern(@Body() dto: RaiseAttendanceConcernDto) {
    return this.notes.raiseConcern(dto);
  }

  @Post('concerns/:id/note')
  submitNote(@Param('id') id: string, @Body() dto: SubmitAttendanceNoteDto) {
    return this.notes.submitNote(id, dto);
  }

  @Get()
  getMonth(@Query() query: FindAttendanceQueryDto) {
    return this.attendanceService.getMonth(
      query.userId,
      query.year,
      query.month,
    );
  }
}
