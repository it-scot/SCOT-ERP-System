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
import { AnnualLeaveSubmissionService } from './annual-leave-submission.service';
import {
  FindAnnualSubmissionsQueryDto,
  FindAnnualWindowQueryDto,
  FindMyAnnualSubmissionQueryDto,
  OpenAnnualLeaveWindowDto,
  RejectAnnualLeaveSubmissionDto,
  RequestAnnualLeaveChangeDto,
  ReviewAnnualLeaveSubmissionDto,
  SubmitAnnualLeaveDto,
} from './dto/annual-leave-submission.dto';

@Controller('leaves/annual-submissions')
@UseGuards(InternalWriteGuard)
export class AnnualLeaveSubmissionController {
  constructor(private readonly submissions: AnnualLeaveSubmissionService) {}

  @Get('window')
  getWindow(@Query() query: FindAnnualWindowQueryDto) {
    return this.submissions.getWindow(query.targetYear);
  }

  @Post('window')
  openWindow(@Body() dto: OpenAnnualLeaveWindowDto) {
    return this.submissions.openOrUpdateWindow(dto);
  }

  @Get('mine')
  getMine(@Query() query: FindMyAnnualSubmissionQueryDto) {
    return this.submissions.getMine(query.userId, query.targetYear);
  }

  @Get('reminders')
  getReminders(@Query() query: FindMyAnnualSubmissionQueryDto) {
    return this.submissions.getReminders(query.userId, query.targetYear);
  }

  @Get('team')
  listTeam(@Query() query: FindAnnualSubmissionsQueryDto) {
    return this.submissions.listForSupervisor(
      query.actorUserId,
      query.targetYear,
      query.status,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  submit(@Body() dto: SubmitAnnualLeaveDto) {
    return this.submissions.submit(dto);
  }

  @Post(':id/request-change')
  @HttpCode(HttpStatus.OK)
  requestChange(
    @Param('id') id: string,
    @Body() dto: RequestAnnualLeaveChangeDto,
  ) {
    return this.submissions.requestQuarterChange(id, dto);
  }

  @Patch(':id/approve-change')
  approveChange(
    @Param('id') id: string,
    @Body() dto: ReviewAnnualLeaveSubmissionDto,
  ) {
    return this.submissions.approveQuarterChange(id, dto);
  }

  @Patch(':id/reject-change')
  rejectChange(
    @Param('id') id: string,
    @Body() dto: RejectAnnualLeaveSubmissionDto,
  ) {
    return this.submissions.rejectQuarterChange(id, dto);
  }

  @Get()
  list(@Query() query: FindAnnualSubmissionsQueryDto) {
    return this.submissions.listForHr(
      query.actorUserId,
      query.targetYear,
      query.status,
    );
  }

  @Patch(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: ReviewAnnualLeaveSubmissionDto,
  ) {
    return this.submissions.approve(id, dto);
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectAnnualLeaveSubmissionDto) {
    return this.submissions.reject(id, dto);
  }
}
