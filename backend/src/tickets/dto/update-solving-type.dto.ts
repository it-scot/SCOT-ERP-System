import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role, TicketSolvingType } from '@prisma/client';

export class UpdateSolvingTypeDto {
  @IsEnum(TicketSolvingType)
  solvingType!: TicketSolvingType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
