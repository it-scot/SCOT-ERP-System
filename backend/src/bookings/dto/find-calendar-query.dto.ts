import { IsEnum, IsOptional, Matches } from 'class-validator';
import { BookingType } from '@prisma/client';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Confirmed bookings that overlap an inclusive Asia/Colombo day range (month calendar). */
export class FindCalendarQueryDto {
  @Matches(DAY, { message: 'from must be YYYY-MM-DD' })
  from!: string;

  @Matches(DAY, { message: 'to must be YYYY-MM-DD' })
  to!: string;

  @IsOptional()
  @IsEnum(BookingType)
  type?: BookingType;
}
