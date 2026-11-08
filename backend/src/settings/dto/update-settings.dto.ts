import { Type } from 'class-transformer';
import {
  Allow,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Role } from '@prisma/client';

/**
 * PATCH /api/settings body.
 * `@Allow()` keeps nullable PDF/logo fields on the ValidationPipe whitelist
 * when the client sends `null` to clear them (forbidNonWhitelisted).
 */
export class UpdateSettingsDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(10)
  maxPhotoSizeMB?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(10)
  maxDocumentSizeMB?: number;

  /** Leave Policy PDF data URL. Pass `null` or `""` to clear. */
  @Allow()
  @IsOptional()
  @ValidateIf((_, value) => typeof value === 'string')
  @IsString()
  @MaxLength(16_000_000)
  leavePolicyPdfUrl?: string | null;

  @Allow()
  @IsOptional()
  @ValidateIf((_, value) => typeof value === 'string')
  @IsString()
  @MaxLength(255)
  leavePolicyFileName?: string | null;

  /** Campus letterhead logo data URL. Pass `null` or `""` to clear. */
  @Allow()
  @IsOptional()
  @ValidateIf((_, value) => typeof value === 'string')
  @IsString()
  @MaxLength(8_000_000)
  campusLogoUrl?: string | null;

  @IsEnum(Role)
  actorRole!: Role;
}
