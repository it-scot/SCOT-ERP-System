import {
  Gender,
  MaritalStatus,
  OnboardingDocumentKind,
  Title,
} from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
  ONBOARDING_SCAN_DATA_MIMES,
} from '../../common/validators/request-constraints';

const trimOptional = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const trimRequired = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class PublicOnboardingProfileDto {
  @IsOptional()
  @IsEnum(Title)
  title?: Title;

  @Transform(trimRequired)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @Transform(trimRequired)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @Transform(trimRequired)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName!: string;

  @IsDateString()
  dateOfBirth!: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsEnum(MaritalStatus)
  maritalStatus?: MaritalStatus;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  nic?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  personalEmail?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  permanentAddress?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  temporaryAddress?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  passportNumber?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  landline?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  personalMobile2?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  emergencyContactName?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyContactRelationship?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContactPhone?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  emergencyContactAddress?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  bankAccountNumber?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bankBranch?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  medicalConditions?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  allergies?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  doctorName?: string;

  @Transform(trimOptional)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  doctorPhone?: string;
}

export class PublicOnboardingDocumentDto {
  @IsEnum(OnboardingDocumentKind)
  kind!: OnboardingDocumentKind;

  @Transform(trimRequired)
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
