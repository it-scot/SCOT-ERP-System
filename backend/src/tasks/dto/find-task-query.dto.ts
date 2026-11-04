import { IsNotEmpty, IsString } from 'class-validator';

export class FindTaskQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
