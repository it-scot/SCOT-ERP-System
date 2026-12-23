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
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { AddQuotationDto } from './dto/add-quotation.dto';
import { AddQuotationsBatchDto } from './dto/add-quotations-batch.dto';
import { CreateProcurementCommentDto } from './dto/create-procurement-comment.dto';
import { CreateProcurementDto } from './dto/create-procurement.dto';
import { DeleteQuotationDto } from './dto/delete-quotation.dto';
import { FindProcurementQueryDto } from './dto/find-procurement-query.dto';
import { SelectQuotationDto } from './dto/select-quotation.dto';
import { UpdateProcurementStatusDto } from './dto/update-procurement-status.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { ProcurementService } from './procurement.service';

@Controller('procurement')
@UseGuards(InternalWriteGuard)
export class ProcurementController {
  constructor(private readonly procurement: ProcurementService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateProcurementDto) {
    return this.procurement.create(dto);
  }

  @Get()
  findAll(@Query() query: FindProcurementQueryDto) {
    return this.procurement.findAll(query);
  }

  @Get(':id/comments')
  listComments(@Param('id') id: string) {
    return this.procurement.listComments(id);
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateProcurementCommentDto,
  ) {
    return this.procurement.addComment(id, dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.procurement.findOne(id);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateProcurementStatusDto,
  ) {
    return this.procurement.updateStatus(id, dto);
  }

  @Post(':id/quotations')
  @HttpCode(HttpStatus.CREATED)
  addQuotation(@Param('id') id: string, @Body() dto: AddQuotationDto) {
    return this.procurement.addQuotation(id, dto);
  }

  @Post(':id/quotations/batch')
  @HttpCode(HttpStatus.CREATED)
  addQuotationsBatch(
    @Param('id') id: string,
    @Body() dto: AddQuotationsBatchDto,
  ) {
    return this.procurement.addQuotationsBatch(id, dto);
  }

  @Patch(':id/quotations/:quotationId')
  updateQuotation(
    @Param('id') id: string,
    @Param('quotationId') quotationId: string,
    @Body() dto: UpdateQuotationDto,
  ) {
    return this.procurement.updateQuotation(id, quotationId, dto);
  }

  @Delete(':id/quotations/:quotationId')
  deleteQuotation(
    @Param('id') id: string,
    @Param('quotationId') quotationId: string,
    @Query() query: DeleteQuotationDto,
  ) {
    return this.procurement.deleteQuotation(id, quotationId, query);
  }

  @Patch(':id/quotations/:quotationId/select')
  selectQuotation(
    @Param('id') id: string,
    @Param('quotationId') quotationId: string,
    @Body() dto: SelectQuotationDto,
  ) {
    return this.procurement.selectQuotation(id, quotationId, dto);
  }
}
