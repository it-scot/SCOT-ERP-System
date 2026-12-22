import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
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

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export class FindCoworkerAttendanceQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID)
  userId?: string;
}
