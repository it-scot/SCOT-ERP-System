import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { BookingType, Role } from '@prisma/client';

export const BOOKING_LIST_STATUSES = [
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type BookingListStatus = (typeof BOOKING_LIST_STATUSES)[number];

export const MAX_BOOKING_LIST_LIMIT = 100;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `GET /api/bookings` has two modes:
 * - with `date`: the campus schedule for one Asia/Colombo day (any user, optional `type`);
 * - without `date`: the paginated all-bookings list (Admin & Logistics only, needs `actorRole`).
 */
export class FindBookingsQueryDto {
  @IsOptional()
  @Matches(DAY, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @IsOptional()
  @IsEnum(BookingType)
  type?: BookingType;

  /** All-bookings list: the caller's role. Only ADMIN_LOGISTICS is allowed. */
  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;

  /** All-bookings list: first day (inclusive, Asia/Colombo) of the start-date range. */
  @IsOptional()
  @Matches(DAY, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  /** All-bookings list: last day (inclusive, Asia/Colombo) of the start-date range. */
  @IsOptional()
  @Matches(DAY, { message: 'to must be YYYY-MM-DD' })
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  roomId?: string;

  /** Classroom location, for example "Building 01 (Main)". */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  building?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  departmentId?: string;

  /** CONFIRMED = upcoming or in progress. COMPLETED = confirmed and already ended. */
  @IsOptional()
  @IsIn(BOOKING_LIST_STATUSES)
  status?: BookingListStatus;

  /** Matches the booker, a person it is for, the room, or the facility. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_BOOKING_LIST_LIMIT)
  limit?: number;

  /** Start date order. Defaults to newest first. */
  @IsOptional()
  @IsIn(['newest', 'oldest'])
  sort?: 'newest' | 'oldest';
}
