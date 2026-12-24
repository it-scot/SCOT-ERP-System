import {
  IsDateString,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class HrMeetingAvailabilityQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsDateString()
  date!: string;
}
