import { IsNotEmpty, IsString } from 'class-validator';

export class FindMyBookingsQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
