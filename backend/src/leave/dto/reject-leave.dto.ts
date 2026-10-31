import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RejectLeaveDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
