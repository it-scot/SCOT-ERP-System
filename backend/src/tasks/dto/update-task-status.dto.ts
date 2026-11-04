import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { TaskStatus } from '@prisma/client';

export class UpdateTaskStatusDto {
  @IsEnum(TaskStatus)
  status!: TaskStatus;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
