import { Module } from '@nestjs/common';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  controllers: [RoomsController, BookingsController],
  providers: [RoomsService, BookingsService],
  exports: [RoomsService, BookingsService],
})
export class ClassroomModule {}
