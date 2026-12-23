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
import { ActorQueryDto } from './dto/actor-query.dto';
import { ApprovePolicyDto } from './dto/approve-policy.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { CreatePolicyTypeDto } from './dto/create-policy-type.dto';
import { FindPoliciesQueryDto } from './dto/find-policies-query.dto';
import { RejectPolicyDto } from './dto/reject-policy.dto';
import { PoliciesService } from './policies.service';

@Controller('policies')
@UseGuards(InternalWriteGuard)
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get('types')
  listTypes() {
    return this.policies.listTypes();
  }

  @Post('types')
  createType(@Body() dto: CreatePolicyTypeDto) {
    return this.policies.createType(dto);
  }

  @Get('pending')
  findPending(@Query() query: ActorQueryDto) {
    return this.policies.findPending(query.actorUserId, query.actorRole);
  }

  @Get()
  findAll(@Query() query: FindPoliciesQueryDto) {
    return this.policies.findAll(query);
  }

  @Get('by-type/:typeId')
  findVersions(@Param('typeId') typeId: string, @Query() query: ActorQueryDto) {
    return this.policies.findVersions(
      typeId,
      query.actorUserId,
      query.actorRole,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: ActorQueryDto) {
    return this.policies.findOne(id, query.actorUserId, query.actorRole);
  }

  @Post()
  create(@Body() dto: CreatePolicyDto) {
    return this.policies.create(dto);
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ApprovePolicyDto) {
    return this.policies.approve(id, dto);
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectPolicyDto) {
    return this.policies.reject(id, dto);
  }
}
