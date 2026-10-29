import { IsNotEmpty, IsString } from 'class-validator';

export class FindNotificationsQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
