import { IsEmail, IsNotEmpty } from 'class-validator';

export class FindMeQueryDto {
  @IsEmail()
  @IsNotEmpty()
  email!: string;
}
