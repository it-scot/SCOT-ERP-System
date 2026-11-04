import { IsNotEmpty, IsString } from 'class-validator';

export class ApproveLeaveDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
