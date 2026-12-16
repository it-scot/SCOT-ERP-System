import { CreateUserDto } from '../../users/dto/create-user.dto';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class EnrollOnboardingDto extends CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;
}
