import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ClassroomBookingLogAction, Role } from '@prisma/client';

export class FindActivityLogsQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  /** Filter by log createdAt (inclusive start, YYYY-MM-DD). */
  @IsOptional()
  @IsDateString()
  from?: string;

  /** Filter by log createdAt (inclusive end, YYYY-MM-DD). */
  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsEnum(ClassroomBookingLogAction)
  action?: ClassroomBookingLogAction;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  /** Filter by who performed the action. */
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
