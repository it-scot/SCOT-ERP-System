import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateTicketMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;

  @IsString()
  @IsNotEmpty()
  senderId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
