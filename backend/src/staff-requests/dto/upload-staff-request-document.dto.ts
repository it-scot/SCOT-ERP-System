import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
} from '../../common/validators/request-constraints';
import { withDocumentDataUrlMime } from '../../files/file-policy';

export class UploadStaffRequestDocumentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;

  @Transform(
    ({ value, obj }: { value: unknown; obj?: Record<string, unknown> }) =>
      typeof value === 'string'
        ? withDocumentDataUrlMime(
            value,
            typeof obj?.fileName === 'string' ? obj.fileName : '',
          )
        : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(DOCUMENT_DATA_MIMES)
  fileUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}
