import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';

export class UpdateAssetTypeDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'Short code must be letters/numbers only',
  })
  shortCode?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
