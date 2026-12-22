import { Role } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateOffDayWorkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @Matches(DATE)
  date!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(500)
  reason!: string;
}

export class DecideOffDayWorkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  decisionNote?: string;
}

export class FindOffDayWorkQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID)
  userId?: string;
}
