import { IsEnum } from 'class-validator';
import { Role } from '@prisma/client';

export class DeleteLetterQueryDto {
  @IsEnum(Role)
  actorRole!: Role;
}
