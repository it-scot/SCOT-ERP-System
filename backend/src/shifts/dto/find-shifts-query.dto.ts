import { Role, ShiftStaffType, StaffType } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';

export class FindShiftsQueryDto {
  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;

  /** Filter by shift audience (ACADEMIC / NON_ACADEMIC / BOTH). */
  @IsOptional()
  @IsEnum(ShiftStaffType)
  staffType?: ShiftStaffType;

  /**
   * When set (ACADEMIC | NON_ACADEMIC), return shifts that may be assigned
   * to that user staff type (matching + BOTH).
   */
  @IsOptional()
  @IsEnum(StaffType)
  forStaffType?: StaffType;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  activeOnly?: boolean;
}
