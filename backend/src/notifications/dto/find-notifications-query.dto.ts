import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class FindNotificationsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId?: string;
}
