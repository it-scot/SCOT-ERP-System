import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { AssetCategory, Role } from '@prisma/client';

export class CreateAssetTypeDto {
  @IsEnum(AssetCategory)
  category!: AssetCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'Short code must be letters/numbers only',
  })
  shortCode?: string;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
