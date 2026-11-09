import { IsNotEmpty, IsString } from 'class-validator';

export class CancelInterDeptRequestDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}
