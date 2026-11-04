import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role } from '@prisma/client';

export class DeleteQuotationDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
