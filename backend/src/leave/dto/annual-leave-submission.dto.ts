import { AnnualLeaveSubmissionStatus, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export class FindAnnualWindowQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  targetYear?: number;
}

export class OpenAnnualLeaveWindowDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  targetYear!: number;

  @IsDateString()
  deadline!: string;

  @IsOptional()
  @IsBoolean()
  isOpen?: boolean;
}

export class FindMyAnnualSubmissionQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  userId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  targetYear?: number;
}

export class SubmitAnnualLeaveDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  userId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  targetYear!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(31)
  @IsDateString({}, { each: true })
  dates!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class FindAnnualSubmissionsQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  actorUserId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  targetYear?: number;

  @IsOptional()
  @IsEnum(AnnualLeaveSubmissionStatus)
  status?: AnnualLeaveSubmissionStatus;
}

export class ReviewAnnualLeaveSubmissionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}

export class RejectAnnualLeaveSubmissionDto extends ReviewAnnualLeaveSubmissionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  rejectionReason!: string;
}
