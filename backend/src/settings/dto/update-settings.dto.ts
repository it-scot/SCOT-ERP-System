import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '@prisma/client';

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

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  leavePolicyText?: string;

  /** SCOT Campus letterhead logo as a data URL (JPG/PNG/WEBP). Pass empty string to clear. */
  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  campusLogoUrl?: string | null;

  @IsEnum(Role)
  actorRole!: Role;
}
