import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role, TicketSolvingType } from '@prisma/client';

export class UpdateSolvingTypeDto {
  @IsEnum(TicketSolvingType)
  solvingType!: TicketSolvingType;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
