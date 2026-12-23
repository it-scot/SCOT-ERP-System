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
import { CreateShiftDto } from './dto/create-shift.dto';
import { FindShiftsQueryDto } from './dto/find-shifts-query.dto';
import { UpdateShiftDto } from './dto/update-shift.dto';
import { ShiftsService } from './shifts.service';

@Controller('shifts')
@UseGuards(InternalWriteGuard)
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get()
  findAll(@Query() query: FindShiftsQueryDto) {
    return this.shifts.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.shifts.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateShiftDto) {
    return this.shifts.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateShiftDto) {
    return this.shifts.update(id, dto);
  }
}
