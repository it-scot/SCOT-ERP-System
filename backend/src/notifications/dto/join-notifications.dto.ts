import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class JoinNotificationsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  userId!: string;
}
