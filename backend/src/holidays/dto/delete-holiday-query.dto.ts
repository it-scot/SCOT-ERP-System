import { Role } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class DeleteHolidayQueryDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;
}
