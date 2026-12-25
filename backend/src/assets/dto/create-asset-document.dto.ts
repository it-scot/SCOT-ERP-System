import {
  AssetCategory,
  AssetCondition,
  AssetDocumentType,
  Role,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AssetDocumentConditionItemDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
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
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  employeeUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  @ArrayMaxSize(50)
  assetIds!: string[];

  /** Required for RETURN and CLEARANCE (active assignment ids). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  @ArrayMaxSize(50)
  assignmentIds?: string[];

  /** Per-asset condition chosen on the document UI (applied on confirm). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssetDocumentConditionItemDto)
  conditions?: AssetDocumentConditionItemDto[];

  /** Optional Helpdesk ticket linked to this handover / return document. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  linkedTicketId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
