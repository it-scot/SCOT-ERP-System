import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { EmploymentStatus, Role } from '@prisma/client';

const REACTIVATE_EMPLOYMENT_STATUSES = [
  EmploymentStatus.PERMANENT,
  EmploymentStatus.PROBATION,
  EmploymentStatus.CONTRACT,
  EmploymentStatus.INTERN,
  EmploymentStatus.TRAINEE,
] as const;

export class ReactivateUserDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsIn(REACTIVATE_EMPLOYMENT_STATUSES)
  status?: EmploymentStatus;
}
