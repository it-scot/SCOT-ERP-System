import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AssetCategory, AssetManagedBy, AssetStatus } from '@prisma/client';

export class FindAssetsQueryDto {
  @IsOptional()
  @IsEnum(AssetCategory)
  category?: AssetCategory;

  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  @IsOptional()
  @IsEnum(AssetManagedBy)
  managedBy?: AssetManagedBy;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  type?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
