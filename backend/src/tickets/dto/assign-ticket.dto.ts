import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';

export class AssignTicketDto {
  @IsArray()
  @IsString({ each: true })
  @ArrayUnique()
  @MaxLength(64, { each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  @ArrayMaxSize(50)
  assigneeIds!: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
