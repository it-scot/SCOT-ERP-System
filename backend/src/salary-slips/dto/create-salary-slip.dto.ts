import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Role } from '@prisma/client';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
} from '../../common/validators/request-constraints';

export class CreateSalarySlipDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(DOCUMENT_DATA_MIMES)
  fileUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  uploadedById!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
