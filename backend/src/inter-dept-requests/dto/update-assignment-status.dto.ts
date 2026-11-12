import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { InterDeptAssignmentStatus } from '@prisma/client';

export class UpdateAssignmentStatusDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(InterDeptAssignmentStatus)
  status!: InterDeptAssignmentStatus;
}
