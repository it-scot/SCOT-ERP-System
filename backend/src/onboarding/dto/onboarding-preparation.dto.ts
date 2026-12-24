import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { OnboardingActorDto } from './onboarding-actor.dto';

const trimRequired = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimOptional = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

export class OnboardingPreparationItemDto {
  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  assetId?: string;

  @Transform(trimRequired)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  serialNumber?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  quantity!: number;
}

export class MarkOnboardingItReadyDto extends OnboardingActorDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/@scot\.lk$/i, {
    message: 'Official email must be a valid @scot.lk address',
  })
  scotEmail!: string;

  @IsArray()
  @ArrayMinSize(1, {
    message: 'Add at least one IT asset row before marking ready',
  })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => OnboardingPreparationItemDto)
  items!: OnboardingPreparationItemDto[];
}

export class MarkOnboardingAdminReadyDto extends OnboardingActorDto {
  @IsArray()
  @ArrayMinSize(1, {
    message: 'Add at least one Admin asset row before marking ready',
  })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => OnboardingPreparationItemDto)
  items!: OnboardingPreparationItemDto[];
}

export class SubmitHodRequirementsDto extends OnboardingActorDto {
  @IsArray()
  @ArrayMinSize(1, {
    message: 'Select or add at least one required item before submitting',
  })
  @ArrayMaxSize(30)
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value
          .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
          .filter(Boolean)
      : value,
  )
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(160, { each: true })
  items!: string[];
}
