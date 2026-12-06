import { Module } from '@nestjs/common';
import { HolidaysModule } from '../holidays/holidays.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

/** Catalog reads plus create, list, and cancel. No booking UI yet. */
@Module({
  imports: [HolidaysModule],
  controllers: [BookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
