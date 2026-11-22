import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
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
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  ClassroomFacility,
  ClassroomProgram,
  ClassroomRecurrenceFreq,
  Role,
} from '@prisma/client';
import { TIME_RE } from '../classroom-rules';

export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  bookerId!: string;

  @IsDateString()
  date!: string;

  @IsString()
  @Matches(TIME_RE, { message: 'startTime must be HH:mm' })
  startTime!: string;

  @IsString()
  @Matches(TIME_RE, { message: 'endTime must be HH:mm' })
  endTime!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  roomIds!: string[];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  seats!: number;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @IsEnum(ClassroomProgram)
  program!: ClassroomProgram;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(ClassroomFacility, { each: true })
  facilities?: ClassroomFacility[];

  @ValidateIf(
    (dto: CreateBookingDto) =>
      Array.isArray(dto.facilities) && dto.facilities.includes(ClassroomFacility.OTHER),
  )
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  facilitiesOther?: string;

  @ValidateIf(
    (dto: CreateBookingDto) =>
      Array.isArray(dto.facilities) &&
      dto.facilities.includes(ClassroomFacility.GENERATOR),
  )
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  generatorReason?: string;

  /** Staff member conducting the session. Defaults to booker when omitted and no inChargeOther. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  inChargeUserId?: string;

  /** Free-text in-charge for non-staff (guest lecturer). Mutually exclusive with staff pick. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  inChargeOther?: string;

  @IsOptional()
  @IsEnum(ClassroomRecurrenceFreq)
  recurrenceFreq?: ClassroomRecurrenceFreq;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  recurrenceCount?: number;

  /** Required when booking a frozen Sat/Sun (Admin / DI only). */
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  freezeOverrideReason?: string;

  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;
}
