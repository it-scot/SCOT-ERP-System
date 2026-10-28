import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { LetterType, Role } from '@prisma/client';

export class CreateLetterDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @IsEnum(LetterType)
  type!: LetterType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsDateString()
  issuedAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  fileUrl?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsString()
  @IsNotEmpty()
  uploadedById!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
