import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateProcurementCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message!: string;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
