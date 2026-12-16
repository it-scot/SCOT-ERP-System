import { OnboardingDocumentKind } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
  ONBOARDING_SCAN_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class PublicOnboardingProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName!: string;

  @IsDateString()
  dateOfBirth!: string;
}

export class PublicOnboardingDocumentDto {
  @IsEnum(OnboardingDocumentKind)
  kind!: OnboardingDocumentKind;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(12_000_000)
  @IsAllowedDataUrl([...ONBOARDING_SCAN_DATA_MIMES, ...DOCUMENT_DATA_MIMES])
  fileUrl!: string;
}
