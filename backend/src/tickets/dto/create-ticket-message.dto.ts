import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';

export class CreateTicketMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  senderId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
