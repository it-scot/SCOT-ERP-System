import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CreateSalarySlipDto } from './dto/create-salary-slip.dto';
import { DeleteSalarySlipQueryDto } from './dto/delete-salary-slip-query.dto';
import { FindSalarySlipsQueryDto } from './dto/find-salary-slips-query.dto';
import { SalarySlipService } from './salary-slip.service';

@Controller('salary-slips')
export class SalarySlipController {
  constructor(private readonly salarySlips: SalarySlipService) {}

  @Get()
  findAll(@Query() query: FindSalarySlipsQueryDto) {
    return this.salarySlips.findByUser(query.userId, query.actorId, query.actorRole);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateSalarySlipDto) {
    return this.salarySlips.create(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteSalarySlipQueryDto) {
    return this.salarySlips.remove(id, query.actorUserId, query.actorRole);
  }
}
