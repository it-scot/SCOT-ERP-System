import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role, TicketPriority } from '@prisma/client';

export class UpdateTicketPriorityDto {
  @IsEnum(TicketPriority)
  priority!: TicketPriority;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
