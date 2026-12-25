import { AssetCategory } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ExportAssetsQueryDto {
  @IsEnum(AssetCategory)
  category!: AssetCategory;

  /** Optional asset type name (omit or pass "ALL" to include every type in the category). */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  type?: string;
}
