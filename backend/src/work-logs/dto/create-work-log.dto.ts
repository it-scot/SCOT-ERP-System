import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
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
  ticketId?: string;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
