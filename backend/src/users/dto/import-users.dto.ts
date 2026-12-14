import { IsEnum } from 'class-validator';
import { Role } from '@prisma/client';

export class ImportUsersDto {
  @IsEnum(Role)
  actorRole!: Role;
}
