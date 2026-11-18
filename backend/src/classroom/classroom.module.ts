import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { ClassroomWeekendScheduler } from './classroom-weekend.scheduler';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  imports: [NotificationsModule],
  controllers: [RoomsController, BookingsController],
  providers: [RoomsService, BookingsService, ClassroomWeekendScheduler],
  exports: [RoomsService, BookingsService],
})
export class ClassroomModule {}
