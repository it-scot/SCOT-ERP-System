import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { LetterType, Role } from '@prisma/client';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
} from '../../common/validators/request-constraints';

export class CreateLetterDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  @IsEnum(LetterType)
  type!: LetterType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsDateString()
  issuedAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(DOCUMENT_DATA_MIMES)
  fileUrl?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  uploadedById!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
