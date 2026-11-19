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
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role } from '@prisma/client';
import { BookingsService } from './bookings.service';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { FindActivityLogsQueryDto } from './dto/find-activity-logs-query.dto';
import {
  FindAllBookingsQueryDto,
  FindCalendarQueryDto,
  FindDepartmentBookingsQueryDto,
  FindMyBookingsQueryDto,
  FindTimelineQueryDto,
  FindUtilizationQueryDto,
  FindWeekendQueryDto,
} from './dto/find-bookings-query.dto';

class FindBookingQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}

@Controller('classroom/bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateBookingDto) {
    return this.bookings.create(dto);
  }

  @Get('my')
  findMine(@Query() query: FindMyBookingsQueryDto) {
    return this.bookings.findMine(query);
  }

  @Get('department')
  findDepartment(@Query() query: FindDepartmentBookingsQueryDto) {
    return this.bookings.findDepartment(query);
  }

  @Get('all')
  findAll(@Query() query: FindAllBookingsQueryDto) {
    return this.bookings.findAll(query);
  }

  @Get('calendar')
  findCalendar(@Query() query: FindCalendarQueryDto) {
    return this.bookings.findCalendar(query);
  }

  @Get('weekend')
  findWeekend(@Query() query: FindWeekendQueryDto) {
    return this.bookings.findWeekend(query);
  }

  @Get('timeline')
  findTimeline(@Query() query: FindTimelineQueryDto) {
    return this.bookings.findTimeline(query);
  }

  @Get('activity-logs')
  findActivityLogs(@Query() query: FindActivityLogsQueryDto) {
    return this.bookings.findActivityLogs(query);
  }

  @Get('utilization')
  findUtilization(@Query() query: FindUtilizationQueryDto) {
    return this.bookings.findUtilization(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: FindBookingQueryDto) {
    return this.bookings.findOne(id, query.actorUserId, query.actorRole);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelBookingDto) {
    return this.bookings.cancel(id, dto);
  }
}
