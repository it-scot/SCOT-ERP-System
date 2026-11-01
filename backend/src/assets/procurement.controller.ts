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
} from '@nestjs/common';
import { AddQuotationDto } from './dto/add-quotation.dto';
import { CreateProcurementDto } from './dto/create-procurement.dto';
import { FindProcurementQueryDto } from './dto/find-procurement-query.dto';
import { SelectQuotationDto } from './dto/select-quotation.dto';
import { UpdateProcurementStatusDto } from './dto/update-procurement-status.dto';
import { ProcurementService } from './procurement.service';

@Controller('procurement')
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

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.procurement.findOne(id);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateProcurementStatusDto) {
    return this.procurement.updateStatus(id, dto);
  }

  @Post(':id/quotations')
  @HttpCode(HttpStatus.CREATED)
  addQuotation(@Param('id') id: string, @Body() dto: AddQuotationDto) {
    return this.procurement.addQuotation(id, dto);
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
