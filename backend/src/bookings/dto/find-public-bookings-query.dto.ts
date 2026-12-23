import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const PUBLIC_BOOKING_STATUSES = [
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'ALL',
] as const;
export type PublicBookingStatus = (typeof PUBLIC_BOOKING_STATUSES)[number];

/** Query for the unauthenticated `GET /api/bookings/public`. Every field is optional. */
export class FindPublicBookingsQueryDto {
  /** Asia/Colombo day. Defaults to today. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  /** Classroom location, for example "Building 01 (Main)". Omit for all buildings. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  building?: string;

  /** CONFIRMED (default) = upcoming or in progress, COMPLETED = already ended, CANCELLED, or ALL. */
  @IsOptional()
  @IsIn(PUBLIC_BOOKING_STATUSES)
  status?: PublicBookingStatus;
}
