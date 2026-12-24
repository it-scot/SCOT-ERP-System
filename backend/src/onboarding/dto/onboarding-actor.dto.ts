import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class OnboardingActorQueryDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;
}

export class OnboardingActorDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;
}

export class ConfirmOnboardingDto extends OnboardingActorDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Employee ID is required' })
  @Matches(/^(\d+|T\d+)$/, {
    message: 'Employee ID must be digits (56) or temporary T# (T1)',
  })
  @MaxLength(12)
  employeeId!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  departmentId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(150)
  designation?: string;
}

export class UpdateOnboardingJoiningDateDto extends OnboardingActorDto {
  @IsDateString()
  joiningDate!: string;
}

export class FindOnboardingQueryDto extends OnboardingActorQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;
}
