import { IsNotEmpty, IsString } from 'class-validator';

export class FindLettersQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
