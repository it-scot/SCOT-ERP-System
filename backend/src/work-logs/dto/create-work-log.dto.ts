import {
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
} from 'class-validator';
import { Type } from 'class-transformer';
import { Role, WorkLogType } from '@prisma/client';

export class CreateWorkLogDto {
  @IsDateString()
  date!: string;

  @IsEnum(WorkLogType)
  workType!: WorkLogType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(24)
  hours!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(59)
  minutes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  ticketId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
