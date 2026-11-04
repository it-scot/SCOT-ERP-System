import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { Role } from '@prisma/client';

export class UpdateTicketQueueDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  queueNumber!: number;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
