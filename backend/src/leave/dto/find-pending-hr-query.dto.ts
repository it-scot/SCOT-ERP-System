import { LeaveType } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class FindPendingHrQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsEnum(LeaveType)
  type?: LeaveType;
}
