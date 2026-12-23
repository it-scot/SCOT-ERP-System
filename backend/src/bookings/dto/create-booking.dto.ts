import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  BookingReasonType,
  BookingType,
  ProjectorReasonType,
  RecurrenceRule,
  Role,
} from '@prisma/client';

/** How many weekly or biweekly rows one request may create. */
export const MAX_BOOKING_OCCURRENCES = 52;

/** Most units of one facility a single booking can reserve. */
export const MAX_FACILITY_QUANTITY = 500;

/** How many people one classroom booking can be made for. */
export const MAX_BOOKED_FOR = 50;

export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  /** Temporary dashboard role. DI / HR / Admin may Book for any department. */
  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;

  @IsEnum(BookingType)
  type!: BookingType;

  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  classroomId?: string;

  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.FACILITY)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  facilityTypeId?: string;

  /**
   * Facility only. Books the facility for that classroom booking's exact start and end.
   * When set, startDateTime and endDateTime are not used.
   */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.FACILITY)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  linkedClassroomBookingId?: string;

  @ValidateIf((dto: CreateBookingDto) => !dto.linkedClassroomBookingId)
  @IsDateString()
  startDateTime?: string;

  @ValidateIf((dto: CreateBookingDto) => !dto.linkedClassroomBookingId)
  @IsDateString()
  endDateTime?: string;

  /** Required for a classroom booking. Must be at least 1 and at most that room's maxSeats. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seatCount?: number;

  /** Required for a classroom booking. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsEnum(BookingReasonType)
  reasonType?: BookingReasonType;

  /** Classroom: the text for reasonType OTHER (required then). Facility: an optional note. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;

  /** Required for a classroom booking. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  departmentId?: string;

  /** Required for a classroom booking. Who the booking is made for. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BOOKED_FOR)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(64, { each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  bookedForUserIds?: string[];

  /** Classroom bookings only. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  specialNote?: string;

  /**
   * Classroom with a built-in Projector only. Required by the service when that room has a Projector.
   */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsOptional()
  @IsEnum(ProjectorReasonType)
  projectorReasonType?: ProjectorReasonType;

  /** Text for projectorReasonType OTHER (required then). */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  projectorReason?: string;

  /** Facility only. Units to reserve. Defaults to 1. */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.FACILITY)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_FACILITY_QUANTITY)
  quantity?: number;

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

  /**
   * Classroom multi-room batch only. IDs of sibling classroom bookings just created by the same
   * booker for this same slot so the person-overlap check does not block booking multiple rooms.
   */
  @ValidateIf((dto: CreateBookingDto) => dto.type === BookingType.CLASSROOM)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(64, { each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  siblingBookingIds?: string[];
}
