import {
  IsDateString,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateHrMeetingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  @IsDateString()
  meetingDate!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  meetingTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  meetingEndTime!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;
}
