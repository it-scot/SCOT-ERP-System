import { IsEnum, IsNotEmpty } from 'class-validator';
import { Role } from '@prisma/client';

export class DeleteBuildingQueryDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;
}
