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
} from '@nestjs/common';
import { AssignOnboardingAssetDto } from './dto/assign-onboarding-asset.dto';
import { CreateOnboardingInviteDto } from './dto/create-invite.dto';
import { EnrollOnboardingDto } from './dto/enroll-onboarding.dto';
import {
  FindOnboardingQueryDto,
  OnboardingActorDto,
  OnboardingActorQueryDto,
} from './dto/onboarding-actor.dto';
import {
  PublicOnboardingDocumentDto,
  PublicOnboardingProfileDto,
} from './dto/public-onboarding.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get('public/:token')
  publicInvite(@Param('token') token: string) {
    return this.onboarding.publicInvite(token);
  }

  @Post('public/:token/profile')
  saveProfile(
    @Param('token') token: string,
    @Body() dto: PublicOnboardingProfileDto,
  ) {
    return this.onboarding.savePublicProfile(token, dto);
  }

  @Post('public/:token/documents')
  @HttpCode(HttpStatus.CREATED)
  addDocument(
    @Param('token') token: string,
    @Body() dto: PublicOnboardingDocumentDto,
  ) {
    return this.onboarding.addPublicDocument(token, dto);
  }

  @Delete('public/:token/documents/:documentId')
  removeDocument(
    @Param('token') token: string,
    @Param('documentId') documentId: string,
  ) {
    return this.onboarding.removePublicDocument(token, documentId);
  }

  @Post('public/:token/complete')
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

  @Patch(':id/confirm')
  confirm(@Param('id') id: string, @Body() dto: OnboardingActorDto) {
    return this.onboarding.confirm(id, dto.actorUserId, dto.actorRole);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: OnboardingActorDto) {
    return this.onboarding.cancel(id, dto.actorUserId, dto.actorRole);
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
