import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { HalfDayPeriod, LeaveType, ShortLeaveDuration } from '@prisma/client';
import {
  IsAllowedDataUrl,
  TICKET_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class CreateLeaveRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  @IsEnum(LeaveType)
  type!: LeaveType;

  @IsDateString()
  startDate!: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  /** Casual short absences (0.5h / 1h / 1.5h) or legacy SHORT_LEAVE. */
  @ValidateIf(
    (dto: CreateLeaveRequestDto) =>
      dto.type === LeaveType.SHORT_LEAVE ||
      (dto.type === LeaveType.CASUAL && Boolean(dto.shortLeaveDuration)),
  )
  @IsEnum(ShortLeaveDuration)
  shortLeaveDuration?: ShortLeaveDuration;

  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }) => value === true || value === 'true',
  )
  @IsBoolean()
  isHalfDay?: boolean;

  @ValidateIf(
    (dto: CreateLeaveRequestDto) =>
      Boolean(dto.isHalfDay) || dto.type === LeaveType.HALF_DAY,
  )
  @IsEnum(HalfDayPeriod)
  halfDayPeriod?: HalfDayPeriod;

  /** HH:mm — required for Casual short leave / half day. */
  @ValidateIf(
    (dto: CreateLeaveRequestDto) =>
      dto.type === LeaveType.SHORT_LEAVE ||
      Boolean(dto.shortLeaveDuration) ||
      Boolean(dto.isHalfDay) ||
      dto.type === LeaveType.HALF_DAY,
  )
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime?: string;

  @ValidateIf(
    (dto: CreateLeaveRequestDto) =>
      dto.type === LeaveType.SHORT_LEAVE ||
      Boolean(dto.shortLeaveDuration) ||
      Boolean(dto.isHalfDay) ||
      dto.type === LeaveType.HALF_DAY,
  )
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(TICKET_DATA_MIMES)
  attachmentUrl?: string;
}
