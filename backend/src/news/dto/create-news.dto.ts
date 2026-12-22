import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';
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
import {
  IsAllowedDataUrl,
  PHOTO_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class CreateNewsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(800)
  description!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4_000_000)
  @IsAllowedDataUrl(PHOTO_DATA_MIMES)
  imageUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  imageFileName!: string;

  @IsOptional()
  @ValidateIf((dto: CreateNewsDto) => Boolean(dto.externalUrl?.trim()))
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/[^\s]+$/i, {
    message: 'Link must start with http:// or https://',
  })
  externalUrl?: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  publishedAt!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === '' || value === null) return null;
    return typeof value === 'string' ? value.trim() : value;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endsAt?: string | null;
}
