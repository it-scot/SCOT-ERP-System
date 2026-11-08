import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { AssetCondition, Role } from '@prisma/client';

export class AssignAssetDto {
  @ValidateIf((dto: AssignAssetDto) => !dto.departmentId)
  @IsString()
  @IsNotEmpty()
  userId?: string;

  @ValidateIf((dto: AssignAssetDto) => !dto.userId)
  @IsString()
  @IsNotEmpty()
  departmentId?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isTemporary?: boolean;

  @IsOptional()
  @IsString()
  repairRecordId?: string;

  /** Condition recorded at handover / assign time. */
  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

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
