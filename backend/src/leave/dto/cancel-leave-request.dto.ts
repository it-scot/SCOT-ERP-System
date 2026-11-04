import { IsNotEmpty, IsString } from 'class-validator';

export class CancelLeaveRequestDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
