import { StaffRequestType } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateStaffRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  @IsEnum(StaffRequestType)
  type!: StaffRequestType;

  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  addressedTo!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  purpose!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  additionalInfo?: string;
}
