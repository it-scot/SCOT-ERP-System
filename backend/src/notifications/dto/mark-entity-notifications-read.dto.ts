import { NotificationType } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export class MarkEntityNotificationsReadDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @IsEnum(NotificationType, { each: true })
  types?: NotificationType[];
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  ticketId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  leaveRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  taskId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  interDeptRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  procurementRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  assetDocumentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  assetId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  policyDocumentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  onboardingCandidateId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  staffRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID_PATTERN)
  resignationRequestId?: string;
}
