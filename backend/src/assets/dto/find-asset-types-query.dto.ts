import { IsEnum } from 'class-validator';
import { AssetCategory } from '@prisma/client';

export class FindAssetTypesQueryDto {
  @IsEnum(AssetCategory)
  category!: AssetCategory;
}
