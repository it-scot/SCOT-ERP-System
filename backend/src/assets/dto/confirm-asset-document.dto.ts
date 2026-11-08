import { Role } from '@prisma/client';
import { IsEnum, IsString } from 'class-validator';

export class ConfirmAssetDocumentDto {
  @IsString()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
