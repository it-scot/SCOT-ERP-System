import { Role } from '@prisma/client';
import {
  IsEnum,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ConfirmAssetDocumentDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
