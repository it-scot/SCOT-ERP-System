import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { BookingType, RecurrenceRule } from '@prisma/client';

/** How many weekly or biweekly rows one request may create. */
export const MAX_BOOKING_OCCURRENCES = 52;

export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @IsEnum(BookingType)
  type!: BookingType;

  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsString()
  @IsNotEmpty()
  classroomId?: string;

  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.FACILITY)
  @IsString()
  @IsNotEmpty()
  facilityTypeId?: string;

  /** Optional facilities booked for the same classroom slot. Ignored on a facility booking. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  facilityTypeIds?: string[];

  @IsDateString()
  startDateTime!: string;

  @IsDateString()
  endDateTime!: string;

  /** Required for a classroom booking. Must be at least 1 and at most that room's maxSeats. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seatCount?: number;

  /** Required in the service when the classroom has a built-in Projector. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @IsBoolean()
  isRecurring!: boolean;

  @ValidateIf((dto: CreateBookingDto) => dto.isRecurring === true)
  @IsEnum(RecurrenceRule)
  recurrenceRule?: RecurrenceRule;

  /** Required when isRecurring is true. Each occurrence is stored as its own booking. */
  @ValidateIf((dto: CreateBookingDto) => dto.isRecurring === true)
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(MAX_BOOKING_OCCURRENCES)
  occurrenceCount?: number;
}
