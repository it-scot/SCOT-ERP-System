import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';

export class AssignAssetDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isTemporary?: boolean;

  @IsOptional()
  @IsString()
  repairRecordId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
