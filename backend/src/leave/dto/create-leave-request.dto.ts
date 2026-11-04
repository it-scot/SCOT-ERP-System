import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { LeaveType, ShortLeaveDuration } from '@prisma/client';

export class CreateLeaveRequestDto {
  @IsString()
  @IsNotEmpty()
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
  attachmentUrl?: string;
}
