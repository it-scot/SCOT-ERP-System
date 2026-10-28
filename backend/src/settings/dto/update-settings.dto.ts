import { Type } from 'class-transformer';
import { IsEnum, IsNumber, Max, Min } from 'class-validator';
import { Role } from '@prisma/client';

export class UpdateSettingsDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(10)
  maxPhotoSizeMB!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(10)
  maxDocumentSizeMB!: number;

  @IsEnum(Role)
  actorRole!: Role;
}
