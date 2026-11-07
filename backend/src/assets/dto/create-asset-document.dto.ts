import { AssetCategory, AssetDocumentType, Role } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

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

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
