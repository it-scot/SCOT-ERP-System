import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Gender, Title } from '@prisma/client';

export class EmployeePersonalInfoDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  passportNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  permanentAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  temporaryAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  landline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  personalMobile1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  personalMobile2?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  personalEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  medicalConditions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  allergies?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  doctorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  doctorPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  bankAccountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankBranch?: string;
}

export class SpouseDto {
  @IsOptional()
  @IsEnum(Title)
  title?: Title;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  nic?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  workplace?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  designation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  workplaceAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobile2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  landline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  relationship?: string;
}

export class ChildDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsInt()
  @Min(1)
  @Max(5)
  @Type(() => Number)
  order!: number;
}

export class SecondaryRoleDto {
  @IsString()
  @MaxLength(100)
  role!: string;

  @IsOptional()
  @IsDateString()
  effectiveDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
