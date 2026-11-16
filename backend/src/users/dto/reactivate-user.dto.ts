import { IsEnum } from 'class-validator';
import { Role } from '@prisma/client';

export class ReactivateUserDto {
  @IsEnum(Role)
  actorRole!: Role;
}
