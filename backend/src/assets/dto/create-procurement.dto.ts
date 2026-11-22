import { Type } from 'class-transformer';
import {
  IsInt,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AssetCategory, Role } from '@prisma/client';

export class CreateProcurementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  specifications!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9999)
  quantity!: number;

  @IsOptional()
  @IsString()
  linkedTicketId?: string;

  /** IT (DI) or NON_IT (Admin). Defaults from actor role when omitted. */
  @IsOptional()
  @IsEnum(AssetCategory)
  category?: AssetCategory;

  @IsString()
  @IsNotEmpty()
  requestedById!: string;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
