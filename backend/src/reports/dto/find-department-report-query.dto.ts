import { IsDateString, IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Role } from '@prisma/client';

export enum ReportScope {
  TICKETS = 'TICKETS',
  WORK_LOGS = 'WORK_LOGS',
  BOTH = 'BOTH',
}

export class FindDepartmentReportQueryDto {
  @IsString()
  @IsNotEmpty()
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
