import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  AssetCategory,
  AssetCondition,
  AssetStatus,
  Role,
} from '@prisma/client';
import { IsBoundedRecord } from '../../common/validators/request-constraints';

export class CreateAssetDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  assetCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @IsEnum(AssetCategory)
  category!: AssetCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  type!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  brand!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  model!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  serialNumber!: string;

  @IsOptional()
  @IsBoundedRecord()
  specifications?: Record<string, string | number | boolean | null>;

  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  @IsDateString()
  purchaseDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  hasManufacturerWarranty?: boolean;

  @IsOptional()
  @IsDateString()
  warrantyStartDate?: string | null;

  @IsOptional()
  @IsDateString()
  warrantyEndDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  warrantyVendor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  warrantyNotes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  invoiceNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  invoiceVendor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  invoicePhysicalLocation?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
