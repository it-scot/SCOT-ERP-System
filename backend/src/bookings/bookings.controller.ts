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
import { BookingsService } from './bookings.service';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { SaveClassroomDto } from './dto/save-classroom.dto';
import { FindBookingsQueryDto } from './dto/find-bookings-query.dto';
import { FindMyBookingsQueryDto } from './dto/find-my-bookings-query.dto';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateBookingDto) {
    return this.bookings.create(dto);
  }

  @Get('facilities')
  listFacilities() {
    return this.bookings.listFacilities();
  }

  @Get('classrooms')
  listClassrooms() {
    return this.bookings.listClassrooms();
  }

  @Post('classrooms')
  @HttpCode(HttpStatus.CREATED)
  createClassroom(@Body() dto: SaveClassroomDto) {
    return this.bookings.saveClassroom(null, dto);
  }

  @Patch('classrooms/:id')
  updateClassroom(@Param('id') id: string, @Body() dto: SaveClassroomDto) {
    return this.bookings.saveClassroom(id, dto);
  }

  @Get('my')
  findMine(@Query() query: FindMyBookingsQueryDto) {
    return this.bookings.findMine(query);
  }

  @Get()
  findOnDate(@Query() query: FindBookingsQueryDto) {
    return this.bookings.findOnDate(query);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelBookingDto) {
    return this.bookings.cancel(id, dto);
  }
}
