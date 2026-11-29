import { Type } from 'class-transformer';
import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { Role } from '@prisma/client';

/** PATCH /api/settings/booking-lead-times — DI only. Values are whole hours. */
export class UpdateBookingLeadTimesDto {
  @IsEnum(Role)
  actorRole!: Role;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(24 * 60)
  generatorLeadTimeHours!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(24 * 14)
  otherFacilityLeadTimeHours!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(24 * 14)
  classroomLeadTimeHours!: number;
}
