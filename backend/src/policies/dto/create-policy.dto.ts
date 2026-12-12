import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Role } from '@prisma/client';
import {
  IsAllowedDataUrl,
  PDF_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class CreatePolicyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @ValidateIf((o: CreatePolicyDto) => !o.typeName?.trim())
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  typeId?: string;

  @ValidateIf((o: CreatePolicyDto) => !o.typeId?.trim())
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  typeName?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(PDF_DATA_MIMES)
  fileUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}
