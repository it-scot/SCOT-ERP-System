import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';

export class SaveBuildingDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}
