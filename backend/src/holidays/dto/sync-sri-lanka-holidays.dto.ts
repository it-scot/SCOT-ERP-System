import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SyncSriLankaHolidaysDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(2025)
  @Max(2035)
  year!: number;
}
