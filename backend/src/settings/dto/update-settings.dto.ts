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

  @IsEnum(Role)
  actorRole!: Role;
}
