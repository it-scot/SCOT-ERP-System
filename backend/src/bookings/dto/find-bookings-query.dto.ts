import { IsEnum, IsOptional, Matches } from 'class-validator';
import { BookingType } from '@prisma/client';

/** Campus schedule for one Asia/Colombo calendar day. */
export class FindBookingsQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsOptional()
  @IsEnum(BookingType)
  type?: BookingType;
}
