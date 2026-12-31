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
import { AssetCategory } from '@prisma/client';
import {
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { ActorQueryDto } from './dto/actor-query.dto';
import { CalendarQueryDto } from './dto/calendar-query.dto';
import { CompleteStaffRequestDto } from './dto/complete-staff-request.dto';
import { StaffRequestFilesQueryDto } from './dto/staff-request-files-query.dto';
import { UploadStaffRequestDocumentDto } from './dto/upload-staff-request-document.dto';
import {
  ConfirmAssetHandoverDto,
  HandoverActionDto,
} from './dto/handover-action.dto';
import { CreateHrMeetingDto } from './dto/create-hr-meeting.dto';
import { HrMeetingAvailabilityQueryDto } from './dto/hr-meeting-availability-query.dto';
import { CreateResignationDto } from './dto/create-resignation.dto';
import { CreateStaffRequestDto } from './dto/create-staff-request.dto';
import { WithdrawResignationDto } from './dto/withdraw-resignation.dto';
import { StaffRequestsService } from './staff-requests.service';

@Controller('staff-requests')
@UseGuards(InternalWriteGuard)
export class StaffRequestsController {
  constructor(private readonly staffRequests: StaffRequestsService) {}

  @Get('eligibility')
  eligibility(@Query() query: ActorQueryDto) {
    return this.staffRequests.eligibility(query.actorUserId);
  }

  @Get('mine')
  mine(@Query() query: ActorQueryDto) {
    return this.staffRequests.listMine(query.actorUserId);
  }

  private assertOwnUserId(userId: string, req: RequestWithActor) {
    if (req.actor && userId !== req.actor.id) {
      throw new ForbiddenException(
        'Cannot submit or modify requests on behalf of another employee',
      );
    }
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateStaffRequestDto, @Req() req: RequestWithActor) {
    this.assertOwnUserId(dto.userId, req);
    return this.staffRequests.createStaffRequest(dto);
  }

  @Get('inbox')
  inbox(@Query() query: ActorQueryDto) {
    return this.staffRequests.listStaffRequests(query.actorUserId);
  }

  @Get('hr-meeting/availability')
  hrMeetingAvailability(@Query() query: HrMeetingAvailabilityQueryDto) {
    return this.staffRequests.boardroomAvailability(
      query.actorUserId,
      query.date,
    );
  }

  @Get('files')
  files(@Query() query: StaffRequestFilesQueryDto) {
    return this.staffRequests.listStaffRequestFiles(
      query.actorUserId,
      query.userId,
    );
  }

  @Get('files/:id')
  file(@Param('id') id: string, @Query() query: ActorQueryDto) {
    return this.staffRequests.getStaffRequestFile(id, query.actorUserId);
  }

  @Patch(':id/complete')
  complete(@Param('id') id: string, @Body() dto: CompleteStaffRequestDto) {
    return this.staffRequests.completeStaffRequest(id, dto.actorUserId);
  }

  @Post(':id/documents')
  @HttpCode(HttpStatus.CREATED)
  uploadDocument(
    @Param('id') id: string,
    @Body() dto: UploadStaffRequestDocumentDto,
  ) {
    return this.staffRequests.uploadStaffRequestDocument(id, dto);
  }

  @Post('hr-meeting')
  @HttpCode(HttpStatus.CREATED)
  hrMeeting(@Body() dto: CreateHrMeetingDto, @Req() req: RequestWithActor) {
    this.assertOwnUserId(dto.userId, req);
    return this.staffRequests.createHrMeeting(dto);
  }

  @Patch('hr-meeting/:id/cancel')
  cancelHrMeeting(
    @Param('id') id: string,
    @Body() dto: WithdrawResignationDto,
    @Req() req: RequestWithActor,
  ) {
    this.assertOwnUserId(dto.userId, req);
    return this.staffRequests.cancelHrMeeting(id, dto);
  }

  @Post('resignations')
  @HttpCode(HttpStatus.CREATED)
  resign(@Body() dto: CreateResignationDto, @Req() req: RequestWithActor) {
    this.assertOwnUserId(dto.userId, req);
    return this.staffRequests.submitResignation(dto);
  }

  @Get('resignations')
  resignations(@Query() query: ActorQueryDto) {
    return this.staffRequests.listResignations(
      query.actorUserId,
      query.actorRole,
    );
  }

  @Get('calendar')
  calendar(@Query() query: CalendarQueryDto) {
    return this.staffRequests.calendarEvents(
      query.actorUserId,
      query.from,
      query.to,
    );
  }

  @Get('resignations/:id')
  resignation(@Param('id') id: string, @Query() query: ActorQueryDto) {
    return this.staffRequests.getResignation(
      id,
      query.actorUserId,
      query.actorRole,
    );
  }

  @Patch('resignations/:id/withdraw')
  withdraw(
    @Param('id') id: string,
    @Body() dto: WithdrawResignationDto,
    @Req() req: RequestWithActor,
  ) {
    this.assertOwnUserId(dto.userId, req);
    return this.staffRequests.withdrawResignation(id, dto);
  }

  @Patch('resignations/:id/work-handover/initiate')
  initiateWork(@Param('id') id: string, @Body() dto: HandoverActionDto) {
    return this.staffRequests.initiateWorkHandover(id, dto);
  }

  @Patch('resignations/:id/work-handover/complete')
  completeWork(@Param('id') id: string, @Body() dto: HandoverActionDto) {
    return this.staffRequests.completeWorkHandover(id, dto);
  }

  @Get('resignations/:id/assets/admin')
  adminAssets(@Param('id') id: string, @Query() query: ActorQueryDto) {
    return this.staffRequests.listAssignedAssets(
      id,
      query.actorUserId,
      AssetCategory.NON_IT,
    );
  }

  @Get('resignations/:id/assets/it')
  itAssets(@Param('id') id: string, @Query() query: ActorQueryDto) {
    return this.staffRequests.listAssignedAssets(
      id,
      query.actorUserId,
      AssetCategory.IT,
    );
  }

  @Patch('resignations/:id/admin-handover')
  adminHandover(@Param('id') id: string, @Body() dto: ConfirmAssetHandoverDto) {
    return this.staffRequests.confirmAdminHandover(id, dto);
  }

  @Patch('resignations/:id/it-handover')
  itHandover(@Param('id') id: string, @Body() dto: ConfirmAssetHandoverDto) {
    return this.staffRequests.confirmItHandover(id, dto);
  }
}
