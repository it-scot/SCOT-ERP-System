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
import { Role } from '@prisma/client';
import {
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { BookingsService } from './bookings.service';
import { AddLinkedFacilitiesDto } from './dto/add-linked-facilities.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { DeleteBuildingQueryDto } from './dto/delete-building-query.dto';
import { DeleteClassroomQueryDto } from './dto/delete-classroom-query.dto';
import { SaveFacilityLinkDto } from './dto/save-facility-link.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { SaveBuildingDto } from './dto/save-building.dto';
import { SaveClassroomDto } from './dto/save-classroom.dto';
import { FindBookingsQueryDto } from './dto/find-bookings-query.dto';
import { FindCalendarQueryDto } from './dto/find-calendar-query.dto';
import { FindPublicBookingsQueryDto } from './dto/find-public-bookings-query.dto';
import { FindMyBookingsQueryDto } from './dto/find-my-bookings-query.dto';

@Controller('bookings')
@UseGuards(InternalWriteGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Req() req: RequestWithActor, @Body() dto: CreateBookingDto) {
    if (
      req.actor &&
      dto.userId !== req.actor.id &&
      req.actor.role !== Role.ADMIN_LOGISTICS
    ) {
      throw new ForbiddenException(
        'Booking user ID does not match verified account',
      );
    }
    return this.bookings.create(dto);
  }

  /** Public, read-only classroom schedule. No authentication; returns only safe fields. */
  @Get('public')
  listPublic(@Query() query: FindPublicBookingsQueryDto) {
    return this.bookings.listPublic(query);
  }

  /** Confirmed bookings overlapping a day range (month calendar). */
  @Get('calendar')
  findCalendar(@Query() query: FindCalendarQueryDto) {
    return this.bookings.findInRange(query);
  }

  @Get('facilities')
  listFacilities() {
    return this.bookings.listFacilities();
  }

  @Patch('facilities/:id')
  saveFacilityLink(@Param('id') id: string, @Body() dto: SaveFacilityLinkDto) {
    return this.bookings.saveFacilityLink(id, dto);
  }

  @Post(':id/facilities')
  @HttpCode(HttpStatus.CREATED)
  addLinkedFacilities(
    @Param('id') id: string,
    @Body() dto: AddLinkedFacilitiesDto,
  ) {
    return this.bookings.addLinkedFacilities(id, dto);
  }

  @Get('buildings')
  listBuildings() {
    return this.bookings.listBuildings();
  }

  @Post('buildings')
  @HttpCode(HttpStatus.CREATED)
  createBuilding(@Body() dto: SaveBuildingDto) {
    return this.bookings.createBuilding(dto);
  }

  @Patch('buildings/:id')
  updateBuilding(@Param('id') id: string, @Body() dto: SaveBuildingDto) {
    return this.bookings.updateBuilding(id, dto);
  }

  @Delete('buildings/:id')
  deleteBuilding(
    @Param('id') id: string,
    @Query() query: DeleteBuildingQueryDto,
  ) {
    return this.bookings.deleteBuilding(id, query.actorRole);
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

  @Delete('classrooms/:id')
  deleteClassroom(
    @Param('id') id: string,
    @Query() query: DeleteClassroomQueryDto,
  ) {
    return this.bookings.deleteClassroom(id, query.actorRole);
  }

  @Get('my')
  findMine(@Query() query: FindMyBookingsQueryDto) {
    return this.bookings.findMine(query);
  }

  /** With `date`: the day schedule. Without it: the paginated all-bookings list (Admin & Logistics only). */
  @Get()
  find(@Query() query: FindBookingsQueryDto) {
    return query.date
      ? this.bookings.findOnDate({ ...query, date: query.date })
      : this.bookings.listAll(query);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelBookingDto) {
    return this.bookings.cancel(id, dto);
  }
}
