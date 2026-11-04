import { IsNotEmpty, IsString } from 'class-validator';

export class ReviewTaskDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
