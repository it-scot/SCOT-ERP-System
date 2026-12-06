import { IsOptional, IsString, Matches } from 'class-validator';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export class FindHolidaysQueryDto {
  @IsOptional()
  @IsString()
  @Matches(DATE_KEY, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_KEY, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}
