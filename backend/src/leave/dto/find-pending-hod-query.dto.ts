import { IsNotEmpty, IsString } from 'class-validator';

export class FindPendingHodQueryDto {
  @IsString()
  @IsNotEmpty()
  hodUserId!: string;
}
