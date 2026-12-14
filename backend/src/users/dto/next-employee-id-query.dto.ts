import { EmploymentStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class NextEmployeeIdQueryDto {
  /** Employment status decides numeric vs temporary (T#) Staff ID. */
  @IsOptional()
  @IsEnum(EmploymentStatus)
  status?: EmploymentStatus;
}
