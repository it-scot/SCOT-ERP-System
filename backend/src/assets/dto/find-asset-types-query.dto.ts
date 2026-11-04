import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { AssetCategory } from '@prisma/client';

export class FindAssetTypesQueryDto {
  @IsEnum(AssetCategory)
  category!: AssetCategory;

  /** Include inactive custom types (for Manage Types). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includeInactive?: boolean;
}
