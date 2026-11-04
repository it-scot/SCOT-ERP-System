import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AssetCategory } from '@prisma/client';

export class NextAssetCodeQueryDto {
  @IsEnum(AssetCategory)
  category!: AssetCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  type!: string;
}
