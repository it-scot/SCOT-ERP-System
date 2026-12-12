import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';

export enum ReportScope {
  TICKETS = 'TICKETS',
  WORK_LOGS = 'WORK_LOGS',
  BOTH = 'BOTH',
}

export class FindDepartmentReportQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;

  @IsEnum(ReportScope)
  type!: ReportScope;
}
