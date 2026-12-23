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
import {
  CreateHolidayDto,
  CreateHolidaysBulkDto,
} from './dto/create-holiday.dto';
import { DeleteHolidayQueryDto } from './dto/delete-holiday-query.dto';
import { FindHolidaysQueryDto } from './dto/find-holidays-query.dto';
import { SyncSriLankaHolidaysDto } from './dto/sync-sri-lanka-holidays.dto';
import { UpdateHolidayDto } from './dto/update-holiday.dto';
import { HolidaysService } from './holidays.service';

@Controller('holidays')
@UseGuards(InternalWriteGuard)
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  @Get()
  findAll(@Query() query: FindHolidaysQueryDto) {
    return this.holidays.findAll(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateHolidayDto) {
    return this.holidays.create(dto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.CREATED)
  createBulk(@Body() dto: CreateHolidaysBulkDto) {
    return this.holidays.createBulk(dto);
  }

  @Post('sync-sri-lanka')
  @HttpCode(HttpStatus.OK)
  syncSriLanka(@Body() dto: SyncSriLankaHolidaysDto) {
    return this.holidays.syncSriLankaHolidays(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateHolidayDto) {
    return this.holidays.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteHolidayQueryDto) {
    return this.holidays.remove(id, query.actorRole, query.actorUserId);
  }
}
