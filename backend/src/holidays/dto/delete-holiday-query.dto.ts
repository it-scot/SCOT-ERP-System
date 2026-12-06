import { Role } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class DeleteHolidayQueryDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
