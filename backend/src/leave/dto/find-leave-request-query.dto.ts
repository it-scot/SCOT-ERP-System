import { IsNotEmpty, IsString } from 'class-validator';

export class FindLeaveRequestQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
