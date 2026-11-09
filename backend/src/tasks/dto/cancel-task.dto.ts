import { IsNotEmpty, IsString } from 'class-validator';

export class CancelTaskDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
