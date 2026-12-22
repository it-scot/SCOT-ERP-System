import { AttendanceConcernKind, Role } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class RaiseAttendanceConcernDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  userId!: string;

  @IsString()
  @Matches(DATE)
  date!: string;

  @IsEnum(AttendanceConcernKind)
  kind!: AttendanceConcernKind;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  hrNote?: string;
}

export class SubmitAttendanceNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(800)
  employeeNote!: string;
}
