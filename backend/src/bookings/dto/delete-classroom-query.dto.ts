import { IsEnum, IsNotEmpty } from 'class-validator';
import { Role } from '@prisma/client';

export class DeleteClassroomQueryDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;
}
