import { AssetCategory, AssetCondition, AssetDocumentType, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AssetDocumentConditionItemDto {
  @IsString()
  assetId!: string;

  @IsEnum(AssetCondition)
  condition!: AssetCondition;
}

export class CreateAssetDocumentDto {
  @IsEnum(AssetDocumentType)
  type!: AssetDocumentType;

  @IsEnum(AssetCategory)
  category!: AssetCategory;

  @IsString()
  employeeUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  assetIds!: string[];

  /** Required for RETURN and CLEARANCE (active assignment ids). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assignmentIds?: string[];

  /** Per-asset condition chosen on the document UI (applied on confirm). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssetDocumentConditionItemDto)
  conditions?: AssetDocumentConditionItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
