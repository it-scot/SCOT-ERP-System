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
import { LeaveType, ShortLeaveDuration } from '@prisma/client';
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

  @ValidateIf((dto: CreateLeaveRequestDto) => dto.type === LeaveType.SHORT_LEAVE)
  @IsEnum(ShortLeaveDuration)
  shortLeaveDuration?: ShortLeaveDuration;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === 'true')
  @IsBoolean()
  isHalfDay?: boolean;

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
