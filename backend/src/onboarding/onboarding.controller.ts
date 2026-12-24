import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  InternalWriteGuard,
  PublicRoute,
} from '../common/guards/internal-access.guard';
import { AssignOnboardingAssetDto } from './dto/assign-onboarding-asset.dto';
import { CreateOnboardingInviteDto } from './dto/create-invite.dto';
import { EnrollOnboardingDto } from './dto/enroll-onboarding.dto';
import {
  ConfirmOnboardingDto,
  FindOnboardingQueryDto,
  OnboardingActorDto,
  OnboardingActorQueryDto,
  UpdateOnboardingJoiningDateDto,
} from './dto/onboarding-actor.dto';
import {
  MarkOnboardingAdminReadyDto,
  MarkOnboardingItReadyDto,
  SubmitHodRequirementsDto,
} from './dto/onboarding-preparation.dto';
import {
  PublicOnboardingDocumentDto,
  PublicOnboardingProfileDto,
} from './dto/public-onboarding.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
@UseGuards(InternalWriteGuard)
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get('public/:token')
  @PublicRoute()
  publicInvite(@Param('token') token: string) {
    return this.onboarding.publicInvite(token);
  }

  @Post('public/:token/profile')
  @PublicRoute()
  saveProfile(
    @Param('token') token: string,
    @Body() dto: PublicOnboardingProfileDto,
  ) {
    return this.onboarding.savePublicProfile(token, dto);
  }

  @Post('public/:token/documents')
  @PublicRoute()
  @HttpCode(HttpStatus.CREATED)
  addDocument(
    @Param('token') token: string,
    @Body() dto: PublicOnboardingDocumentDto,
  ) {
    return this.onboarding.addPublicDocument(token, dto);
  }

  @Delete('public/:token/documents/:documentId')
  @PublicRoute()
  removeDocument(
    @Param('token') token: string,
    @Param('documentId') documentId: string,
  ) {
    return this.onboarding.removePublicDocument(token, documentId);
  }

  @Post('public/:token/complete')
  @PublicRoute()
  complete(@Param('token') token: string) {
    return this.onboarding.completePublic(token);
  }

  @Get()
  list(@Query() query: FindOnboardingQueryDto) {
    return this.onboarding.list(query);
  }

  @Post('invites')
  @HttpCode(HttpStatus.CREATED)
  createInvite(@Body() dto: CreateOnboardingInviteDto) {
    return this.onboarding.createInvite(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: OnboardingActorQueryDto) {
    return this.onboarding.findOne(id, query.actorUserId, query.actorRole);
  }

  @Get(':id/documents/:documentId')
  getDocument(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Query() query: OnboardingActorQueryDto,
  ) {
    return this.onboarding.getDocument(
      id,
      documentId,
      query.actorUserId,
      query.actorRole,
    );
  }

  @Patch(':id/confirm')
  confirm(@Param('id') id: string, @Body() dto: ConfirmOnboardingDto) {
    return this.onboarding.confirm(id, dto);
  }

  @Patch(':id/hod-it-requirements')
  submitHodItRequirements(
    @Param('id') id: string,
    @Body() dto: SubmitHodRequirementsDto,
  ) {
    return this.onboarding.submitHodItRequirements(id, dto);
  }

  @Patch(':id/hod-admin-requirements')
  submitHodAdminRequirements(
    @Param('id') id: string,
    @Body() dto: SubmitHodRequirementsDto,
  ) {
    return this.onboarding.submitHodAdminRequirements(id, dto);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: OnboardingActorDto) {
    return this.onboarding.cancel(id, dto.actorUserId, dto.actorRole);
  }

  @Patch(':id/joining-date')
  updateJoiningDate(
    @Param('id') id: string,
    @Body() dto: UpdateOnboardingJoiningDateDto,
  ) {
    return this.onboarding.updateJoiningDate(
      id,
      dto.joiningDate,
      dto.actorUserId,
      dto.actorRole,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: OnboardingActorQueryDto) {
    return this.onboarding.remove(id, query.actorUserId, query.actorRole);
  }

  @Patch(':id/it-ready')
  markItReady(@Param('id') id: string, @Body() dto: MarkOnboardingItReadyDto) {
    return this.onboarding.markItReady(id, dto);
  }

  @Patch(':id/admin-ready')
  markAdminReady(
    @Param('id') id: string,
    @Body() dto: MarkOnboardingAdminReadyDto,
  ) {
    return this.onboarding.markAdminReady(id, dto);
  }

  @Post(':id/enroll')
  enroll(@Param('id') id: string, @Body() dto: EnrollOnboardingDto) {
    return this.onboarding.enroll(id, dto);
  }

  @Post(':id/assets')
  @HttpCode(HttpStatus.CREATED)
  assignAsset(@Param('id') id: string, @Body() dto: AssignOnboardingAssetDto) {
    return this.onboarding.assignAsset(id, dto);
  }

  @Patch(':id/assets/:holdId/return')
  releaseAsset(
    @Param('id') id: string,
    @Param('holdId') holdId: string,
    @Body() dto: OnboardingActorDto,
  ) {
    return this.onboarding.releaseAsset(
      id,
      holdId,
      dto.actorUserId,
      dto.actorRole,
    );
  }
}
