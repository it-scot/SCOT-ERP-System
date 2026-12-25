import {
  Body,
  Controller,
  Delete,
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
import { AssetCategory, Role } from '@prisma/client';
import {
  InternalAccessGuard,
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { AssetDocumentsService } from './asset-documents.service';
import { AssetsService } from './assets.service';
import { AssignAssetDto } from './dto/assign-asset.dto';
import { ConfirmAssetDocumentDto } from './dto/confirm-asset-document.dto';
import { CreateAssetDocumentDto } from './dto/create-asset-document.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { CreateAssetTypeDto } from './dto/create-asset-type.dto';
import { CreateRepairDto } from './dto/create-repair.dto';
import { DeleteAssetQueryDto } from './dto/delete-asset-query.dto';
import { DeleteAssetTypeQueryDto } from './dto/delete-asset-type-query.dto';
import { ExportAssetsQueryDto } from './dto/export-assets-query.dto';
import { FindAssetTypesQueryDto } from './dto/find-asset-types-query.dto';
import { FindAssetsQueryDto } from './dto/find-assets-query.dto';
import { FindAssignmentsQueryDto } from './dto/find-assignments-query.dto';
import { FindMovementsQueryDto } from './dto/find-movements-query.dto';
import { FindRepairsQueryDto } from './dto/find-repairs-query.dto';
import { IssueScotSealDto } from './dto/issue-scot-seal.dto';
import { NextAssetCodeQueryDto } from './dto/next-asset-code-query.dto';
import { ReturnAssignmentDto } from './dto/return-assignment.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { UpdateAssetTypeDto } from './dto/update-asset-type.dto';
import { UpdateRepairDto } from './dto/update-repair.dto';

@Controller()
@UseGuards(InternalWriteGuard)
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly documents: AssetDocumentsService,
  ) {}

  @Post('assets')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateAssetDto) {
    return this.assets.create(dto);
  }

  @Get('assets')
  findAll(@Query() query: FindAssetsQueryDto) {
    return this.assets.findAll(query);
  }

  @Get('assets/types')
  listTypes(@Query() query: FindAssetTypesQueryDto) {
    return this.assets.listTypes(query);
  }

  @Post('assets/types')
  @HttpCode(HttpStatus.CREATED)
  createType(@Body() dto: CreateAssetTypeDto) {
    return this.assets.createType(dto);
  }

  @Patch('assets/types/:id')
  updateType(@Param('id') id: string, @Body() dto: UpdateAssetTypeDto) {
    return this.assets.updateType(id, dto);
  }

  @Delete('assets/types/:id')
  deleteType(@Param('id') id: string, @Query() query: DeleteAssetTypeQueryDto) {
    return this.assets.deleteType(id, query);
  }

  @Get('assets/next-code')
  nextCode(@Query() query: NextAssetCodeQueryDto) {
    return this.assets.nextCode(query);
  }

  @Post('assets/documents')
  @HttpCode(HttpStatus.CREATED)
  createDocument(@Body() dto: CreateAssetDocumentDto) {
    return this.documents.createDraft(dto);
  }

  @Get('assets/documents/:id')
  findDocument(@Param('id') id: string) {
    return this.documents.findOne(id);
  }

  @Post('assets/documents/:id/confirm')
  confirmDocument(
    @Param('id') id: string,
    @Body() dto: ConfirmAssetDocumentDto,
  ) {
    return this.documents.confirm(id, dto);
  }

  @Get('assets/movements')
  movements(@Query() query: FindMovementsQueryDto) {
    return this.assets.movements(query);
  }

  @Get('assets/toner-stock')
  @UseGuards(InternalAccessGuard)
  tonerStock(@Req() req: RequestWithActor) {
    if (req.actor?.role !== Role.DI && req.actor?.role !== Role.COO) {
      throw new ForbiddenException('Only DI can view toner stock');
    }
    return this.assets.getTonerInventory();
  }

  @Get('assets/export')
  @UseGuards(InternalAccessGuard)
  exportAssets(
    @Query() query: ExportAssetsQueryDto,
    @Req() req: RequestWithActor,
  ) {
    const role = req.actor?.role;
    const allowed =
      (query.category === AssetCategory.IT && role === Role.DI) ||
      (query.category === AssetCategory.NON_IT &&
        role === Role.ADMIN_LOGISTICS);
    if (!allowed) {
      throw new ForbiddenException(
        query.category === AssetCategory.IT
          ? 'Only Digital Infrastructure can export IT assets'
          : 'Only Admin & Logistics can export Non-IT assets',
      );
    }
    return this.assets.exportAssets(query);
  }

  @Get('assets/seals/:sealNumber')
  findBySeal(@Param('sealNumber') sealNumber: string) {
    return this.assets.findBySealNumber(sealNumber);
  }

  @Get('assets/:id')
  findOne(@Param('id') id: string) {
    return this.assets.findOne(id);
  }

  @Get('assets/:id/history')
  history(@Param('id') id: string) {
    return this.assets.history(id);
  }

  @Patch('assets/:id')
  update(@Param('id') id: string, @Body() dto: UpdateAssetDto) {
    return this.assets.update(id, dto);
  }

  @Delete('assets/:id')
  remove(@Param('id') id: string, @Query() query: DeleteAssetQueryDto) {
    return this.assets.remove(
      id,
      query.actorUserId,
      query.actorRole,
      query.reason,
    );
  }

  @Post('assets/:id/assign')
  @HttpCode(HttpStatus.CREATED)
  assign(@Param('id') id: string, @Body() dto: AssignAssetDto) {
    return this.assets.assign(id, dto);
  }

  @Post('assets/:id/repairs')
  @HttpCode(HttpStatus.CREATED)
  createRepair(@Param('id') id: string, @Body() dto: CreateRepairDto) {
    return this.assets.createRepair(id, dto);
  }

  @Post('assets/:id/seals')
  @HttpCode(HttpStatus.CREATED)
  issueSeal(@Param('id') id: string, @Body() dto: IssueScotSealDto) {
    return this.assets.issueScotSeal(id, dto);
  }

  @Get('asset-assignments')
  findAssignments(@Query() query: FindAssignmentsQueryDto) {
    return this.assets.findAssignments(query);
  }

  @Patch('asset-assignments/:id/return')
  returnAssignment(@Param('id') id: string, @Body() dto: ReturnAssignmentDto) {
    return this.assets.returnAssignment(id, dto);
  }

  @Get('asset-repairs')
  findRepairs(@Query() query: FindRepairsQueryDto) {
    return this.assets.findRepairs(query);
  }

  @Patch('asset-repairs/:id')
  updateRepair(@Param('id') id: string, @Body() dto: UpdateRepairDto) {
    return this.assets.updateRepair(id, dto);
  }
}
