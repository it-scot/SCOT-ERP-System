import { ArrayUnique, IsArray, IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role } from '@prisma/client';

export class AssignTicketDto {
  @IsArray()
  @IsString({ each: true })
  @ArrayUnique()
  assigneeIds!: string[];

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
