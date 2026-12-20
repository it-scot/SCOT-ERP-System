import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { EmploymentStatus, Role } from '@prisma/client';

const EXIT_EMPLOYMENT_STATUSES = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
] as const;

export class RemoveUserQueryDto {
  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;

  @IsOptional()
  @IsIn(EXIT_EMPLOYMENT_STATUSES)
  status?: EmploymentStatus;
}
