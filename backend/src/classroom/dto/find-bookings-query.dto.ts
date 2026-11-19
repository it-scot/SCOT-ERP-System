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
import { ClassroomBookingStatus, Role } from '@prisma/client';

export class FindMyBookingsQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @IsOptional()
  @IsEnum(ClassroomBookingStatus)
  status?: ClassroomBookingStatus;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  /** Optional; when set must match `userId` (My bookings are always own). */
  @IsOptional()
  @IsString()
  bookerId?: string;
}

export class FindDepartmentBookingsQueryDto {
  @IsString()
  @IsNotEmpty()
  hodUserId!: string;

  @IsOptional()
  @IsEnum(ClassroomBookingStatus)
  status?: ClassroomBookingStatus;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  bookerId?: string;
}

export class FindAllBookingsQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsEnum(ClassroomBookingStatus)
  status?: ClassroomBookingStatus;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  bookerId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export enum ClassroomCalendarScope {
  ALL = 'ALL',
  MINE = 'MINE',
  DEPARTMENT = 'DEPARTMENT',
}

export class FindCalendarQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  /** Campus calendar filter — default ALL (every confirmed booking). */
  @IsOptional()
  @IsEnum(ClassroomCalendarScope)
  scope?: ClassroomCalendarScope;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;
}

export class DeleteRoomQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}

export class FindWeekendQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}

export class FindTimelineQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsDateString()
  date!: string;

  @IsOptional()
  @IsString()
  departmentId?: string;
}

/** Admin / DI / HR / COO classroom utilization report. */
export class FindUtilizationQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;
}
